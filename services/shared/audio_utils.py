"""Shared audio processing utilities for BoloBrief inference services."""

from __future__ import annotations

import io
import struct
import wave
from pathlib import Path

import numpy as np
import soundfile as sf


def convert_to_wav(
    input_path: str | Path,
    output_path: str | Path,
    target_sr: int = 16_000,
    mono: bool = True,
) -> Path:
    """Convert any supported audio format to WAV (16 kHz mono by default).

    Uses *torchaudio* for robust format handling (webm, ogg, mp3, …).
    Falls back to *soundfile* when torchaudio cannot decode the file.

    Args:
        input_path: Source audio file.
        output_path: Destination WAV file.
        target_sr: Target sample rate in Hz.
        mono: Down-mix to single channel when ``True``.

    Returns:
        Resolved ``Path`` of the written WAV file.

    Raises:
        RuntimeError: If the file cannot be decoded by any backend.
    """
    input_path = Path(input_path)
    output_path = Path(output_path)

    waveform = None
    sr = None

    # --- primary path: torchaudio (handles webm, ogg, mp3, …) --------
    try:
        import torchaudio  # type: ignore[import-untyped]

        waveform_t, sr = torchaudio.load(str(input_path))

        # Down-mix to mono
        if mono and waveform_t.shape[0] > 1:
            waveform_t = waveform_t.mean(dim=0, keepdim=True)

        # Resample
        if sr != target_sr:
            waveform_t = torchaudio.functional.resample(waveform_t, sr, target_sr)
            sr = target_sr

        torchaudio.save(str(output_path), waveform_t, sr)
        return output_path.resolve()
    except Exception:
        pass  # fall through to soundfile

    # --- fallback: soundfile ------------------------------------------
    try:
        data, sr = sf.read(str(input_path), dtype="float32")

        if mono and data.ndim > 1:
            data = data.mean(axis=1)

        if sr != target_sr:
            # Simple linear-interpolation resampling (good enough for speech)
            duration = len(data) / sr
            n_samples = int(duration * target_sr)
            indices = np.linspace(0, len(data) - 1, n_samples)
            data = np.interp(indices, np.arange(len(data)), data)
            sr = target_sr

        sf.write(str(output_path), data, sr, subtype="PCM_16")
        return output_path.resolve()
    except Exception as exc:
        raise RuntimeError(
            f"Could not decode audio file: {input_path}"
        ) from exc


def get_audio_duration(file_path: str | Path) -> float:
    """Return the duration of an audio file in seconds.

    Tries *soundfile* first, then falls back to *torchaudio*.
    """
    file_path = Path(file_path)

    try:
        info = sf.info(str(file_path))
        return info.duration
    except Exception:
        pass

    try:
        import torchaudio

        info = torchaudio.info(str(file_path))
        return info.num_frames / info.sample_rate
    except Exception as exc:
        raise RuntimeError(
            f"Cannot determine duration for: {file_path}"
        ) from exc


def validate_audio_file(file_path: str | Path) -> bool:
    """Return ``True`` if *file_path* looks like a readable audio file."""
    file_path = Path(file_path)
    if not file_path.is_file():
        return False

    try:
        sf.info(str(file_path))
        return True
    except Exception:
        pass

    try:
        import torchaudio

        torchaudio.info(str(file_path))
        return True
    except Exception:
        return False


def numpy_to_wav_bytes(
    audio_array: np.ndarray,
    sample_rate: int,
    subtype: str = "PCM_16",
) -> bytes:
    """Convert a float32 NumPy array to in-memory WAV bytes.

    Args:
        audio_array: 1-D float32 waveform (values in [-1, 1]).
        sample_rate: Sample rate in Hz.
        subtype: PCM subtype for *soundfile* (default ``PCM_16``).

    Returns:
        Raw ``bytes`` of a valid WAV file.
    """
    buf = io.BytesIO()
    # Ensure 1-D
    if audio_array.ndim > 1:
        audio_array = audio_array.squeeze()
    sf.write(buf, audio_array, sample_rate, format="WAV", subtype=subtype)
    return buf.getvalue()
