"""BoloBrief Text-to-Speech FastAPI service (DhVaani).

Lazy-loads the ARTPARK DhVaani model on first inference request and exposes
``/synthesize`` and ``/synthesize_to_file`` endpoints that return generated
speech audio.
"""

from __future__ import annotations

import base64
import gc
import io
import logging
import os
import sys
import tempfile
import time
import threading
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import numpy as np
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Ensure the shared package is importable
# ---------------------------------------------------------------------------
_SERVICES_DIR = Path(__file__).resolve().parent.parent
if str(_SERVICES_DIR) not in sys.path:
    sys.path.insert(0, str(_SERVICES_DIR))

from shared.audio_utils import numpy_to_wav_bytes, get_audio_duration, validate_audio_file  # noqa: E402

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
_DEFAULT_LOCAL_MODEL = Path.home() / "Models" / "DhVaani-0.5"
MODEL_PATH: str = os.getenv(
    "MODEL_PATH",
    str(_DEFAULT_LOCAL_MODEL) if _DEFAULT_LOCAL_MODEL.is_dir() else "ARTPARK-IISc/DhVaani-0.5",
)
TTS_BACKEND: str = os.getenv("TTS_BACKEND", "auto").strip().lower()
DEVICE: str = os.getenv("DEVICE", "cpu")
DEFAULT_REFERENCE_WAV: str | None = os.getenv("DEFAULT_REFERENCE_WAV")
DEFAULT_REFERENCE_TEXT: str | None = os.getenv("DEFAULT_REFERENCE_TEXT")
OUTPUT_DIR: Path = Path(os.getenv("TTS_OUTPUT_DIR", tempfile.gettempdir())) / "bolobrief_tts"

# Fast Indian-language neural voices via edge-tts
_EDGE_VOICE_MAP: dict[str, str] = {
    "en-in": "en-IN-NeerjaNeural",
    "kn-in": "kn-IN-SapnaNeural",
    "hi-in": "hi-IN-SwaraNeural",
    "ta-in": "ta-IN-PallaviNeural",
    "te-in": "te-IN-ShrutiNeural",
    "mr-in": "mr-IN-AarohiNeural",
    "bn-in": "bn-IN-TanishaaNeural",
    "gu-in": "gu-IN-DhwaniNeural",
    "ml-in": "ml-IN-SobhanaNeural",
    "pa-in": "pa-IN-OjasNeural",
    "en": "en-IN-NeerjaNeural",
    "kn": "kn-IN-SapnaNeural",
    "hi": "hi-IN-SwaraNeural",
    "ta": "ta-IN-PallaviNeural",
    "te": "te-IN-ShrutiNeural",
    "mr": "mr-IN-AarohiNeural",
    "bn": "bn-IN-TanishaaNeural",
    "gu": "gu-IN-DhwaniNeural",
    "ml": "ml-IN-SobhanaNeural",
    "pa": "pa-IN-OjasNeural",
}


def _resolve_edge_voice(language: str) -> str:
    norm = (language or "en-IN").strip().lower()
    if norm == "auto":
        return "en-IN-NeerjaNeural"
    if norm in _EDGE_VOICE_MAP:
        return _EDGE_VOICE_MAP[norm]
    base = norm.split("-")[0].split("_")[0]
    return _EDGE_VOICE_MAP.get(base, "en-IN-NeerjaNeural")


async def _synthesize_edge(text: str, language: str) -> bytes:
    """Synthesize speech using edge-tts for fast Indian-language neural voices."""
    import edge_tts  # type: ignore[import-untyped]

    voice = _resolve_edge_voice(language)
    communicate = edge_tts.Communicate(text, voice)
    chunks: list[bytes] = []
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            chunks.append(chunk["data"])
    if not chunks:
        raise RuntimeError("edge-tts returned no audio chunks")
    return b"".join(chunks)

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("tts-service")

# ---------------------------------------------------------------------------
# Global model state
# ---------------------------------------------------------------------------
_model: Any | None = None
_model_lock = threading.Lock()
_model_load_error: str | None = None
_sampling_rate: int = 24_000  # DhVaani default


def _load_model() -> Any:
    """Load the DhVaani model (thread-safe, idempotent)."""
    global _model, _model_load_error, _sampling_rate

    if _model is not None:
        return _model

    with _model_lock:
        if _model is not None:
            return _model

        logger.info("Loading DhVaani model from %s on device=%s …", MODEL_PATH, DEVICE)
        t0 = time.perf_counter()
        try:
            from transformers import AutoModel  # type: ignore[import-untyped]

            _model = (
                AutoModel.from_pretrained(
                    MODEL_PATH,
                    trust_remote_code=True,
                    token=True,
                )
                .to(DEVICE)
                .eval()
            )
            # Read sampling rate from model if available
            if hasattr(_model, "sampling_rate"):
                _sampling_rate = int(_model.sampling_rate)

            elapsed = time.perf_counter() - t0
            logger.info(
                "DhVaani model loaded in %.1f s (sampling_rate=%d)",
                elapsed,
                _sampling_rate,
            )
            _model_load_error = None
            return _model
        except Exception as exc:
            _model_load_error = str(exc)
            logger.exception("Failed to load DhVaani model")
            raise


def _unload_model() -> None:
    """Unload the model and free memory."""
    global _model, _model_load_error

    with _model_lock:
        if _model is not None:
            del _model
            _model = None
            logger.info("DhVaani model unloaded")

            try:
                import torch
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()
                if hasattr(torch, "mps") and hasattr(torch.mps, "empty_cache"):
                    torch.mps.empty_cache()
            except Exception:
                pass

            gc.collect()


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------
class SynthesizeRequest(BaseModel):
    """Body for ``POST /synthesize``."""

    text: str = Field(..., min_length=1, description="Text to synthesize")
    language: str = Field("kn-IN", description="BCP-47 language tag")
    reference_audio: str | None = Field(
        None,
        description="Base64-encoded WAV of the reference speaker (optional)",
    )
    reference_text: str | None = Field(
        None,
        description="Transcript of the reference audio (optional)",
    )
    num_steps: int = Field(16, ge=1, le=128, description="Diffusion steps")
    guidance_scale: float = Field(3.0, ge=0.0, le=20.0, description="Classifier-free guidance scale")
    output_format: str = Field(
        "wav",
        description="'wav' returns audio/wav bytes; 'json' returns base64 JSON",
    )


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _resolve_reference(req: SynthesizeRequest) -> tuple[str, str]:
    """Return (reference_wav_path, reference_text) from the request or defaults.

    Raises HTTPException if no reference is available.
    """
    ref_wav_path: str | None = None
    ref_text: str | None = req.reference_text
    tmp_path: str | None = None

    # Decode base64 reference if provided
    if req.reference_audio:
        try:
            audio_bytes = base64.b64decode(req.reference_audio)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid base64 in reference_audio")

        fd, tmp_path = tempfile.mkstemp(suffix=".wav")
        os.close(fd)
        with open(tmp_path, "wb") as f:
            f.write(audio_bytes)
        ref_wav_path = tmp_path

    # Fall back to env-configured default
    if ref_wav_path is None and DEFAULT_REFERENCE_WAV:
        p = Path(DEFAULT_REFERENCE_WAV)
        if p.is_file():
            ref_wav_path = str(p)
        else:
            logger.warning("DEFAULT_REFERENCE_WAV %s not found", DEFAULT_REFERENCE_WAV)

    if ref_wav_path is None:
        # Look in the bundled reference/ directory
        ref_dir = Path(__file__).resolve().parent / "reference"
        candidates = sorted(ref_dir.glob("*.wav"))
        if candidates:
            ref_wav_path = str(candidates[0])
            logger.info("Using bundled reference: %s", ref_wav_path)

    if ref_wav_path is None:
        raise HTTPException(
            status_code=400,
            detail=(
                "No reference audio provided and no default reference configured. "
                "Set DEFAULT_REFERENCE_WAV or place a .wav in services/tts/reference/."
            ),
        )

    if ref_text is None:
        ref_text = DEFAULT_REFERENCE_TEXT or ""

    return ref_wav_path, ref_text


# ---------------------------------------------------------------------------
# FastAPI App
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    logger.info("TTS service starting — model will lazy-load on first request")
    yield
    _unload_model()
    logger.info("TTS service shut down")


app = FastAPI(
    title="BoloBrief TTS Service",
    description="Text-to-speech powered by ARTPARK DhVaani",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Request logging middleware
# ---------------------------------------------------------------------------
@app.middleware("http")
async def log_requests(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - t0) * 1000
    logger.info(
        "%s %s — %d (%.0f ms)",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
    )
    return response


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@app.get("/health")
async def health():
    """Return service health and model readiness status."""
    return {
        "status": "ok",
        "backend": TTS_BACKEND,
        "model_loaded": _model is not None,
        "model_name": "DhVaani-0.5" if TTS_BACKEND == "dhvaani" else f"edge-tts ({TTS_BACKEND})",
        "sampling_rate": _sampling_rate,
    }


@app.post("/synthesize")
async def synthesize(req: SynthesizeRequest):
    """Synthesize speech from text.

    Uses fast Indian-language neural TTS (edge-tts) by default when no custom
    voice-cloning reference audio is provided, and falls back to DhVaani-0.5.
    """
    use_edge = (
        TTS_BACKEND in ("auto", "edge")
        and not req.reference_audio
    )
    if use_edge:
        try:
            t0 = time.perf_counter()
            mp3_bytes = await _synthesize_edge(req.text, req.language)
            logger.info(
                "edge-tts synthesis done in %.2f s (lang=%s, bytes=%d)",
                time.perf_counter() - t0,
                req.language,
                len(mp3_bytes),
            )
            if req.output_format == "json":
                return {
                    "audio_base64": base64.b64encode(mp3_bytes).decode("ascii"),
                    "content_type": "audio/mpeg",
                    "backend": "edge-tts",
                }
            return Response(content=mp3_bytes, media_type="audio/mpeg")
        except Exception as exc:
            if TTS_BACKEND == "edge":
                raise HTTPException(status_code=503, detail=f"edge-tts failed: {exc}")
            logger.warning("edge-tts failed (%s); falling back to DhVaani-0.5", exc)

    # --- Ensure DhVaani model is loaded -----------------------------------
    try:
        model = _load_model()
    except Exception:
        raise HTTPException(
            status_code=503,
            detail=f"Model not available: {_model_load_error or 'unknown error'}",
        )

    # --- Resolve reference audio ------------------------------------------
    tmp_ref: str | None = None
    try:
        ref_wav_path, ref_text = _resolve_reference(req)
        # Track if we created a temp file for cleanup
        if req.reference_audio:
            tmp_ref = ref_wav_path

        # --- Synthesize ---------------------------------------------------
        t0 = time.perf_counter()
        audio: np.ndarray = model.synthesize(
            text=req.text,
            prompt_wav=ref_wav_path,
            prompt_text=ref_text,
            num_step=req.num_steps,
            guidance_scale=req.guidance_scale,
        )
        inference_time = time.perf_counter() - t0

        # Ensure float32 numpy
        if not isinstance(audio, np.ndarray):
            audio = np.array(audio, dtype=np.float32)
        if audio.dtype != np.float32:
            audio = audio.astype(np.float32)

        duration = len(audio) / _sampling_rate
        logger.info(
            "Synthesis done in %.2f s — generated %.1f s of audio",
            inference_time,
            duration,
        )

        # --- Build response -----------------------------------------------
        wav_bytes = numpy_to_wav_bytes(audio, _sampling_rate)

        if req.output_format == "json":
            return {
                "audio_base64": base64.b64encode(wav_bytes).decode("ascii"),
                "sampling_rate": _sampling_rate,
                "duration_seconds": round(duration, 2),
            }

        return Response(
            content=wav_bytes,
            media_type="audio/wav",
            headers={
                "X-Duration-Seconds": str(round(duration, 2)),
                "X-Sampling-Rate": str(_sampling_rate),
            },
        )

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Synthesis failed")
        raise HTTPException(status_code=500, detail=f"Synthesis error: {exc}")
    finally:
        if tmp_ref:
            try:
                os.unlink(tmp_ref)
            except OSError:
                pass


@app.post("/synthesize_to_file")
async def synthesize_to_file(req: SynthesizeRequest):
    """Synthesize speech and save to a file.  Returns the file path."""
    # --- Ensure model is loaded -------------------------------------------
    try:
        model = _load_model()
    except Exception:
        raise HTTPException(
            status_code=503,
            detail=f"Model not available: {_model_load_error or 'unknown error'}",
        )

    tmp_ref: str | None = None
    try:
        ref_wav_path, ref_text = _resolve_reference(req)
        if req.reference_audio:
            tmp_ref = ref_wav_path

        # --- Synthesize ---------------------------------------------------
        t0 = time.perf_counter()
        audio: np.ndarray = model.synthesize(
            text=req.text,
            prompt_wav=ref_wav_path,
            prompt_text=ref_text,
            num_step=req.num_steps,
            guidance_scale=req.guidance_scale,
        )
        inference_time = time.perf_counter() - t0

        if not isinstance(audio, np.ndarray):
            audio = np.array(audio, dtype=np.float32)
        if audio.dtype != np.float32:
            audio = audio.astype(np.float32)

        duration = len(audio) / _sampling_rate

        # --- Write to file ------------------------------------------------
        import soundfile as sf

        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        filename = f"{uuid.uuid4().hex}.wav"
        out_path = OUTPUT_DIR / filename
        sf.write(str(out_path), audio, _sampling_rate, subtype="PCM_16")

        logger.info(
            "Synthesis to file done in %.2f s — %s (%.1f s)",
            inference_time,
            out_path,
            duration,
        )

        return {
            "file_path": str(out_path),
            "filename": filename,
            "sampling_rate": _sampling_rate,
            "duration_seconds": round(duration, 2),
        }

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Synthesis to file failed")
        raise HTTPException(status_code=500, detail=f"Synthesis error: {exc}")
    finally:
        if tmp_ref:
            try:
                os.unlink(tmp_ref)
            except OSError:
                pass


@app.get("/unload")
async def unload():
    """Unload the model to free memory."""
    was_loaded = _model is not None
    _unload_model()
    return {
        "status": "unloaded" if was_loaded else "already_unloaded",
        "model_loaded": False,
    }


# ---------------------------------------------------------------------------
# Standalone entry-point
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    port = int(os.getenv("TTS_PORT", "8002"))
    uvicorn.run("app:app", host="0.0.0.0", port=port, workers=1, reload=False)
