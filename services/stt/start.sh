#!/bin/bash
set -euo pipefail

# Use the existing SraVaani venv if available, else use system Python.
VENV_PATH="${SRAVAANI_VENV:-$HOME/Projects/indic-speech/sravaani/.venv}"

if [ -f "$VENV_PATH/bin/python" ]; then
    echo "✓ Using SraVaani venv: $VENV_PATH"
    source "$VENV_PATH/bin/activate"
else
    echo "⚠ No venv found at $VENV_PATH — using system Python."
    echo "  Install requirements first: pip install -r requirements.txt"
fi

cd "$(dirname "$0")"

exec uvicorn app:app \
    --host 0.0.0.0 \
    --port "${STT_PORT:-8001}" \
    --workers 1
