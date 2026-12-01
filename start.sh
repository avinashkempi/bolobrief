#!/bin/bash
# BoloBrief — Local Development Startup Script (macOS)
# Starts backend and frontend by default (cloud/API-key mode).
# Pass --local to also initialize local Ollama / SraVaani STT / DhVaani TTS services.

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

USE_LOCAL=false
for arg in "$@"; do
    case "$arg" in
        --local) USE_LOCAL=true ;;
    esac
done

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}"
echo "╔══════════════════════════════════════╗"
echo "║          BoloBrief Startup           ║"
echo "║   Voice-First AI Business Partner    ║"
echo "╚══════════════════════════════════════╝"
echo -e "${NC}"

# Check prerequisites
echo -e "${YELLOW}Checking prerequisites...${NC}"

# Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}✗ Node.js not found. Install Node.js 22.13+${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Node.js $(node --version)${NC}"

if [ "$USE_LOCAL" = true ]; then
    # Check Ollama
    if command -v ollama &> /dev/null; then
        echo -e "${GREEN}✓ Ollama installed${NC}"
        if curl -s http://localhost:11434/api/tags &>/dev/null; then
            echo -e "${GREEN}✓ Ollama API accessible${NC}"
            if ollama list 2>/dev/null | grep -q "qwen3.5:9b"; then
                echo -e "${GREEN}✓ qwen3.5:9b model available${NC}"
            else
                echo -e "${YELLOW}⚠ qwen3.5:9b not found — AI features will use demo mode${NC}"
            fi
        else
            echo -e "${YELLOW}⚠ Ollama not running — starting...${NC}"
            ollama serve &>/dev/null &
            sleep 3
            if curl -s http://localhost:11434/api/tags &>/dev/null; then
                echo -e "${GREEN}✓ Ollama started${NC}"
            else
                echo -e "${YELLOW}⚠ Could not start Ollama — AI features will use demo mode${NC}"
            fi
        fi
    else
        echo -e "${YELLOW}⚠ Ollama not installed — AI features will use demo mode${NC}"
    fi
fi

# Install backend dependencies
echo ""
echo -e "${BLUE}Setting up backend...${NC}"
cd "$SCRIPT_DIR/server"
if [ ! -d "node_modules" ]; then
    echo "Installing backend dependencies..."
    npm install
fi
echo -e "${GREEN}✓ Backend dependencies ready${NC}"

# Create data directories
mkdir -p data uploads

# Seed database if needed
if [ ! -f "data/bolobrief.db" ]; then
    echo "Seeding database with demo data..."
    node src/db/seed.js
    echo -e "${GREEN}✓ Database seeded${NC}"
fi

# Install frontend dependencies
echo ""
echo -e "${BLUE}Setting up frontend...${NC}"
cd "$SCRIPT_DIR/client"
if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm install
fi
echo -e "${GREEN}✓ Frontend dependencies ready${NC}"

# Start services
echo ""
echo -e "${BLUE}Starting services...${NC}"

# Start backend
cd "$SCRIPT_DIR/server"
echo "Starting backend on :3001..."
node src/index.js &
BACKEND_PID=$!

# Wait for backend
sleep 2
if curl -s http://localhost:3001/api/settings &>/dev/null; then
    echo -e "${GREEN}✓ Backend running on http://localhost:3001${NC}"
else
    echo -e "${YELLOW}⚠ Backend may still be starting...${NC}"
fi

# Start frontend
cd "$SCRIPT_DIR/client"
echo "Starting frontend on :5173..."
npx vite --host &
FRONTEND_PID=$!

if [ "$USE_LOCAL" = true ]; then
    # Optional: Start STT service
    if [ -f "$HOME/Projects/indic-speech/sravaani/.venv/bin/python" ]; then
        echo ""
        echo -e "${YELLOW}SraVaani STT venv found. Start STT service? (y/N)${NC}"
        read -t 5 -n 1 START_STT || true
        echo ""
        if [ "$START_STT" = "y" ] || [ "$START_STT" = "Y" ]; then
            cd "$SCRIPT_DIR/services/stt"
            source "$HOME/Projects/indic-speech/sravaani/.venv/bin/activate"
            pip install -q fastapi uvicorn python-multipart 2>/dev/null
            uvicorn app:app --host 0.0.0.0 --port 8001 &
            STT_PID=$!
            echo -e "${GREEN}✓ STT service starting on :8001${NC}"
            deactivate 2>/dev/null || true
        fi
    fi

    # Optional: Start TTS service
    if [ -f "$HOME/Projects/indic-speech/dhvaani/.venv/bin/python" ]; then
        echo ""
        echo -e "${YELLOW}DhVaani TTS venv found. Start TTS service? (y/N)${NC}"
        read -t 5 -n 1 START_TTS || true
        echo ""
        if [ "$START_TTS" = "y" ] || [ "$START_TTS" = "Y" ]; then
            cd "$SCRIPT_DIR/services/tts"
            source "$HOME/Projects/indic-speech/dhvaani/.venv/bin/activate"
            pip install -q fastapi uvicorn python-multipart 2>/dev/null
            MODEL_PATH="$HOME/Models/DhVaani-0.5" uvicorn app:app --host 0.0.0.0 --port 8002 &
            TTS_PID=$!
            echo -e "${GREEN}✓ TTS service starting on :8002${NC}"
            deactivate 2>/dev/null || true
        fi
    fi
fi

echo ""
echo -e "${GREEN}╔══════════════════════════════════════╗"
echo "║         BoloBrief is running!        ║"
echo "╠══════════════════════════════════════╣"
echo "║  Frontend: http://localhost:5173     ║"
echo "║  Backend:  http://localhost:3001     ║"
echo "╚══════════════════════════════════════╝${NC}"
echo ""
echo -e "${YELLOW}Press Ctrl+C to stop all services${NC}"

# Trap Ctrl+C to kill all processes
cleanup() {
    echo ""
    echo -e "${YELLOW}Shutting down...${NC}"
    kill $BACKEND_PID 2>/dev/null || true
    kill $FRONTEND_PID 2>/dev/null || true
    [ -n "$STT_PID" ] && kill $STT_PID 2>/dev/null || true
    [ -n "$TTS_PID" ] && kill $TTS_PID 2>/dev/null || true
    echo -e "${GREEN}All services stopped.${NC}"
    exit 0
}

trap cleanup SIGINT SIGTERM

# Wait for all processes
wait
