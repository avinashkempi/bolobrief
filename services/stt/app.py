"""BoloBrief Speech-to-Text FastAPI service (faster-whisper + SraVaani).

Supports ``faster-whisper`` (default, fast CPU/GPU CTranslate2 with VAD and
Indian language support) and ``ARTPARK-IISc/SraVaani-1.0`` as a configurable
backend via ``STT_BACKEND=faster-whisper|sravaani``.
"""

from __future__ import annotations

import logging
import os
import sys
import tempfile
import time
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import numpy as np
import uvicorn
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware

# ---------------------------------------------------------------------------
# Ensure the shared package is importable
# ---------------------------------------------------------------------------
_SERVICES_DIR = Path(__file__).resolve().parent.parent
if str(_SERVICES_DIR) not in sys.path:
    sys.path.insert(0, str(_SERVICES_DIR))

from shared.audio_utils import convert_to_wav, get_audio_duration  # noqa: E402

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
STT_BACKEND: str = os.getenv("STT_BACKEND", "faster-whisper").strip().lower()
WHISPER_MODEL: str = os.getenv("WHISPER_MODEL", "small")
WHISPER_COMPUTE_TYPE: str = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
MODEL_PATH: str = os.getenv("MODEL_PATH", "ARTPARK-IISc/SraVaani-1.0")
DEVICE: str = os.getenv("DEVICE", "cpu")
PRELOAD_MODEL: bool = os.getenv("PRELOAD_MODEL", "false").strip().lower() == "true"
MAX_FILE_SIZE: int = int(os.getenv("MAX_UPLOAD_SIZE", str(25 * 1024 * 1024)))  # 25 MB default
ALLOWED_EXTENSIONS: set[str] = {".wav", ".webm", ".mp3", ".ogg", ".flac", ".m4a"}

# Indian and common language mappings for Whisper ISO-639-1 codes
_LANG_TO_WHISPER: dict[str, str] = {
    "en": "en",
    "kn": "kn",
    "hi": "hi",
    "ta": "ta",
    "te": "te",
    "mr": "mr",
    "bn": "bn",
    "gu": "gu",
    "ml": "ml",
    "pa": "pa",
    "ur": "ur",
    "as": "as",
    "ne": "ne",
    "sa": "sa",
    "sd": "sd",
}

_WHISPER_TO_APP_LOCALE: dict[str, str] = {
    "en": "en-IN",
    "kn": "kn-IN",
    "hi": "hi-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "mr": "mr-IN",
    "bn": "bn-IN",
    "gu": "gu-IN",
    "ml": "ml-IN",
    "pa": "pa-IN",
}

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("stt-service")

# ---------------------------------------------------------------------------
# Global model state
# ---------------------------------------------------------------------------
_model: Any | None = None
_active_backend: str = STT_BACKEND
_model_lock = threading.Lock()
_model_load_error: str | None = None


def _to_whisper_language(language: str | None) -> str | None:
    if not language:
        return None
    raw = language.strip().lower()
    if not raw or raw == "auto":
        return None
    base = raw.split("-")[0].split("_")[0]
    return _LANG_TO_WHISPER.get(base, base if len(base) == 2 else None)


def _normalize_output_language(detected: str | None, requested: str) -> str:
    code = _to_whisper_language(detected)
    if not code:
        return requested
    req_code = _to_whisper_language(requested)
    if req_code and code == req_code:
        return requested
    return _WHISPER_TO_APP_LOCALE.get(code, code)


def _load_model() -> tuple[Any, str]:
    """Load the configured STT model (thread-safe, idempotent)."""
    global _model, _active_backend, _model_load_error

    if _model is not None:
        return _model, _active_backend

    with _model_lock:
        if _model is not None:
            return _model, _active_backend

        t0 = time.perf_counter()

        if STT_BACKEND == "faster-whisper":
            try:
                from faster_whisper import WhisperModel  # type: ignore[import-untyped]

                device = "cuda" if DEVICE == "cuda" else "cpu"
                compute = "float16" if device == "cuda" else WHISPER_COMPUTE_TYPE
                logger.info(
                    "Loading faster-whisper model '%s' (device=%s, compute_type=%s) …",
                    WHISPER_MODEL,
                    device,
                    compute,
                )
                _model = WhisperModel(WHISPER_MODEL, device=device, compute_type=compute)
                _active_backend = "faster-whisper"
                _model_load_error = None
                logger.info("faster-whisper loaded in %.1f s", time.perf_counter() - t0)
                return _model, _active_backend
            except Exception as exc:
                logger.warning("faster-whisper load failed (%s); falling back to SraVaani", exc)

        logger.info("Loading SraVaani model from %s on device=%s …", MODEL_PATH, DEVICE)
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
            _active_backend = "sravaani"
            _model_load_error = None
            logger.info("SraVaani model loaded in %.1f s", time.perf_counter() - t0)
            return _model, _active_backend
        except Exception as exc:
            _model_load_error = str(exc)
            logger.exception("Failed to load STT model")
            raise


def _unload_model() -> None:
    """Unload the model and free memory."""
    global _model

    with _model_lock:
        if _model is not None:
            del _model
            _model = None
            logger.info("STT model unloaded")

            try:
                import torch

                if torch.cuda.is_available():
                    torch.cuda.empty_cache()
                if hasattr(torch, "mps") and hasattr(torch.mps, "empty_cache"):
                    torch.mps.empty_cache()
            except Exception:
                pass

            import gc

            gc.collect()


# ---------------------------------------------------------------------------
# FastAPI App
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    if PRELOAD_MODEL:
        try:
            _load_model()
        except Exception:
            logger.warning("Pre-load failed; service will retry on first request")
    else:
        logger.info("STT service starting (backend=%s) — model will lazy-load on first request", STT_BACKEND)
    yield
    _unload_model()
    logger.info("STT service shut down")


app = FastAPI(
    title="BoloBrief STT Service",
    description="Speech-to-text powered by faster-whisper and ARTPARK SraVaani",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - t0) * 1000
    logger.info("%s %s — %d (%.0f ms)", request.method, request.url.path, response.status_code, elapsed_ms)
    return response


@app.get("/health")
async def health():
    """Return service health and model readiness status."""
    model_name = WHISPER_MODEL if _active_backend == "faster-whisper" else "SraVaani-1.0"
    return {
        "status": "ok",
        "backend": _active_backend,
        "model_loaded": _model is not None,
        "model_name": model_name,
    }


@app.post("/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    language: str = Form("auto"),
):
    """Transcribe an uploaded audio file with Indian-language support.

    Accepts WAV, WebM, MP3, OGG, FLAC, and M4A formats (max 25 MB).
    """
    suffix = Path(file.filename or "audio.wav").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{suffix}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}",
        )

    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({len(contents) / 1024 / 1024:.1f} MB). Max: {MAX_FILE_SIZE / 1024 / 1024:.0f} MB.",
        )

    try:
        model, backend = _load_model()
    except Exception:
        raise HTTPException(
            status_code=503,
            detail=f"Model not available: {_model_load_error or 'unknown error'}",
        )

    tmp_input = None
    tmp_wav = None
    try:
        tmp_input = tempfile.NamedTemporaryFile(
            suffix=suffix, delete=False, dir=tempfile.gettempdir()
        )
        tmp_input.write(contents)
        tmp_input.close()

        tmp_wav_fd, tmp_wav_path = tempfile.mkstemp(suffix=".wav")
        os.close(tmp_wav_fd)
        tmp_wav = tmp_wav_path

        convert_to_wav(tmp_input.name, tmp_wav, target_sr=16_000)
        duration = get_audio_duration(tmp_wav)

        t0 = time.perf_counter()
        if backend == "faster-whisper":
            whisper_lang = _to_whisper_language(language)
            segments, info = model.transcribe(
                tmp_wav,
                language=whisper_lang,
                beam_size=1,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 400},
            )
            seg_list = list(segments)
            text = " ".join(s.text.strip() for s in seg_list if s.text).strip()
            detected_lang = _normalize_output_language(getattr(info, "language", None), language)
            confidence = float(getattr(info, "language_probability", 0.0)) or None
        else:
            results = model.transcribe(tmp_wav, return_hypotheses=True)
            detected_lang = language or "auto"
            if results and len(results) > 0:
                hypothesis = results[0]
                text = hypothesis.text if hasattr(hypothesis, "text") else str(hypothesis)
                confidence = None
                if hasattr(hypothesis, "score"):
                    confidence = float(hypothesis.score)
                elif hasattr(hypothesis, "avg_log_prob"):
                    confidence = float(np.exp(hypothesis.avg_log_prob))
            else:
                text = ""
                confidence = None

        inference_time = time.perf_counter() - t0
        logger.info(
            "Transcription (%s) done in %.2f s (audio: %.1f s, lang: %s)",
            backend,
            inference_time,
            duration,
            detected_lang,
        )

        return {
            "text": text,
            "language": detected_lang,
            "confidence": confidence,
            "duration_seconds": round(duration, 2),
            "backend": backend,
        }

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Transcription failed")
        raise HTTPException(status_code=500, detail=f"Transcription error: {exc}")
    finally:
        for p in (tmp_input and tmp_input.name, tmp_wav):
            if p:
                try:
                    os.unlink(p)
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


if __name__ == "__main__":
    port = int(os.getenv("STT_PORT", "8001"))
    uvicorn.run("app:app", host="0.0.0.0", port=port, workers=1, reload=False)
