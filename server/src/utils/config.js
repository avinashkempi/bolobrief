import 'dotenv/config';
import { join, resolve } from 'path';

const config = {
  port: parseInt(process.env.PORT, 10) || 3001,

  // Ollama LLM
  ollama: {
    url: process.env.OLLAMA_URL || 'http://localhost:11434',
    model: process.env.OLLAMA_MODEL || 'qwen3.5:9b',
    timeoutMs: parseInt(process.env.OLLAMA_TIMEOUT_MS, 10) || 120_000,
  },

  // SraVaani STT
  stt: {
    url: process.env.STT_URL || 'http://localhost:8001',
    timeoutMs: parseInt(process.env.STT_TIMEOUT_MS, 10) || 60_000,
  },

  // DhVaani TTS
  tts: {
    url: process.env.TTS_URL || 'http://localhost:8002',
    timeoutMs: parseInt(process.env.TTS_TIMEOUT_MS, 10) || 60_000,
  },

  // Demo mode: 'auto' | 'on' | 'off' (default 'on' for deterministic mode)
  demoMode: process.env.DEMO_MODE || 'on',

  // Paths
  uploadDir: resolve(process.env.UPLOAD_DIR || './uploads'),
  dbPath: resolve(process.env.DB_PATH || './data/bolobrief.db'),
};

export default config;
