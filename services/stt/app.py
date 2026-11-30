"""BoloBrief Speech-to-Text FastAPI service (SraVaani).

Lazy-loads the ARTPARK SraVaani model on first inference request and exposes
a ``/transcribe`` endpoint that accepts audio uploads and returns text.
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
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

# ---------------------------------------------------------------------------
# Ensure the shared package is importable
# ---------------------------------------------------------------------------
_SERVICES_DIR = Path(__file__).resolve().parent.parent
if str(_SERVICES_DIR) not in sys.path:
    sys.path.insert(0, str(_SERVICES_DIR))

from shared.audio_utils import convert_to_wav, get_audio_duration, validate_audio_file  # noqa: E402

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
MODEL_PATH: str = os.getenv("MODEL_PATH", "ARTPARK-IISc/SraVaani-1.0")
DEVICE: str = os.getenv("DEVICE", "cpu")
MAX_FILE_SIZE: int = 25 * 1024 * 1024  # 25 MB
ALLOWED_EXTENSIONS: set[str] = {".wav", ".webm", ".mp3", ".ogg", ".flac", ".m4a"}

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
_model_lock = threading.Lock()
_model_load_error: str | None = None


def _load_model() -> Any:
    """Load the SraVaani model (thread-safe, idempotent)."""
    global _model, _model_load_error

    if _model is not None:
        return _model

    with _model_lock:
        # Double-checked locking
        if _model is not None:
            return _model

        logger.info("Loading SraVaani model from %s on device=%s …", MODEL_PATH, DEVICE)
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
            elapsed = time.perf_counter() - t0
            logger.info("SraVaani model loaded in %.1f s", elapsed)
            _model_load_error = None
            return _model
        except Exception as exc:
            _model_load_error = str(exc)
            logger.exception("Failed to load SraVaani model")
            raise


def _unload_model() -> None:
    """Unload the model and free memory."""
    global _model, _model_load_error

    with _model_lock:
        if _model is not None:
            del _model
            _model = None
            logger.info("SraVaani model unloaded")

            # Best-effort GPU/MPS memory cleanup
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
    logger.info("STT service starting — model will lazy-load on first request")
    yield
    _unload_model()
    logger.info("STT service shut down")


app = FastAPI(
    title="BoloBrief STT Service",
    description="Speech-to-text powered by ARTPARK SraVaani",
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
        "model_loaded": _model is not None,
        "model_name": "SraVaani-1.0",
    }


@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...)):
    """Transcribe an uploaded audio file.

    Accepts WAV, WebM, MP3, OGG, FLAC, and M4A formats (max 25 MB).
    """
    # --- Validate extension -----------------------------------------------
    suffix = Path(file.filename or "audio.wav").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{suffix}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}",
        )

    # --- Read and validate size -------------------------------------------
    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({len(contents) / 1024 / 1024:.1f} MB). Max: {MAX_FILE_SIZE / 1024 / 1024:.0f} MB.",
        )

    # --- Ensure model is loaded -------------------------------------------
    try:
        model = _load_model()
    except Exception:
        raise HTTPException(
            status_code=503,
            detail=f"Model not available: {_model_load_error or 'unknown error'}",
        )

    # --- Save to temp, convert, transcribe --------------------------------
    tmp_input = None
    tmp_wav = None
    try:
        # Write uploaded bytes to a temp file
        tmp_input = tempfile.NamedTemporaryFile(
            suffix=suffix, delete=False, dir=tempfile.gettempdir()
        )
        tmp_input.write(contents)
        tmp_input.close()

        # Convert to 16 kHz mono WAV for the model
        tmp_wav_fd, tmp_wav_path = tempfile.mkstemp(suffix=".wav")
        os.close(tmp_wav_fd)
        tmp_wav = tmp_wav_path

        if suffix == ".wav":
            # Still normalise to 16 kHz mono for consistency
            convert_to_wav(tmp_input.name, tmp_wav, target_sr=16_000)
        else:
            convert_to_wav(tmp_input.name, tmp_wav, target_sr=16_000)

        # Get duration
        duration = get_audio_duration(tmp_wav)

        # Transcribe
        t0 = time.perf_counter()
        results = model.transcribe(tmp_wav, return_hypotheses=True)
        inference_time = time.perf_counter() - t0

        logger.info(
            "Transcription done in %.2f s (audio duration: %.1f s)",
            inference_time,
            duration,
        )

        # Extract text from results
        if results and len(results) > 0:
            hypothesis = results[0]
            text = hypothesis.text if hasattr(hypothesis, "text") else str(hypothesis)
            # Try to get confidence / score
            confidence = None
            if hasattr(hypothesis, "score"):
                confidence = float(hypothesis.score)
            elif hasattr(hypothesis, "avg_log_prob"):
                confidence = float(np.exp(hypothesis.avg_log_prob))
        else:
            text = ""
            confidence = None

        return {
            "text": text,
            "language": "auto",
            "confidence": confidence,
            "duration_seconds": round(duration, 2),
        }

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Transcription failed")
        raise HTTPException(status_code=500, detail=f"Transcription error: {exc}")
    finally:
        # Clean up temp files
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


# ---------------------------------------------------------------------------
# Standalone entry-point
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    port = int(os.getenv("STT_PORT", "8001"))
    uvicorn.run("app:app", host="0.0.0.0", port=port, workers=1, reload=False)
