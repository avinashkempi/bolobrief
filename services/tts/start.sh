#!/bin/bash
set -euo pipefail

# Use the existing DhVaani venv if available, else use system Python.
VENV_PATH="${DHVAANI_VENV:-$HOME/Projects/indic-speech/dhvaani/.venv}"

if [ -f "$VENV_PATH/bin/python" ]; then
    echo "✓ Using DhVaani venv: $VENV_PATH"
    source "$VENV_PATH/bin/activate"
else
    echo "⚠ No venv found at $VENV_PATH — using system Python."
    echo "  Install requirements first: pip install -r requirements.txt"
fi

cd "$(dirname "$0")"

# Default to local model weights if available
export MODEL_PATH="${MODEL_PATH:-$HOME/Models/DhVaani-0.5}"

exec uvicorn app:app \
    --host 0.0.0.0 \
    --port "${TTS_PORT:-8002}" \
    --workers 1
