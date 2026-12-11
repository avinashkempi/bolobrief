import dotenv from 'dotenv';
import { existsSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootEnvPath = resolve(__dirname, '../../../.env');
const serverEnvPath = resolve(__dirname, '../../.env');

if (existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
} else if (existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else {
  dotenv.config();
}

function readKeys(prefix) {
  const names = [1, 2, 3].map(slot => `${prefix}_${slot}`);
  const values = [...names, prefix].map(name => process.env[name]?.trim()).filter(Boolean);
  return [...new Set(values)];
}

const groqKeys = readKeys('GROQ_API_KEY');
const requestedLlmProvider = (process.env.LLM_PROVIDER || '').trim().toLowerCase();

const config = {
  port: parseInt(process.env.PORT, 10) || 3001,

  llm: { primaryProvider: requestedLlmProvider === 'groq' ? 'groq' : 'gemini' },

  // Groq LLM & STT
  groq: {
    keys: groqKeys,
    url: process.env.GROQ_URL || 'https://api.groq.com/openai/v1',
    model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    sttModel: process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo',
    timeoutMs: parseInt(process.env.GROQ_TIMEOUT_MS, 10) || 60_000,
  },

  gemini: {
    keys: readKeys('GEMINI_API_KEY'),
    url: 'https://generativelanguage.googleapis.com/v1beta',
    model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
    timeoutMs: parseInt(process.env.GEMINI_TIMEOUT_MS, 10) || 60_000,
  },

  // Hosted transcription starts with Groq. Local workers are also supported.
  stt: {
    provider: (process.env.STT_PROVIDER || (groqKeys.length ? 'groq' : 'local')).toLowerCase(),
    url: process.env.STT_URL || 'http://localhost:8001',
    timeoutMs: parseInt(process.env.STT_TIMEOUT_MS, 10) || 60_000,
  },

  // DhVaani TTS
  tts: {
    url: process.env.TTS_URL || 'http://localhost:8002',
    timeoutMs: parseInt(process.env.TTS_TIMEOUT_MS, 10) || 60_000,
  },

  // Demo mode: 'auto' | 'on' | 'off'
  demoMode: process.env.DEMO_MODE || 'auto',

  // Rate limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 60_000,
    max: process.env.RATE_LIMIT_MAX !== undefined ? parseInt(process.env.RATE_LIMIT_MAX, 10) : 120,
  },

  // Paths & Uploads
  uploadDir: resolve(process.env.UPLOAD_DIR || './uploads'),
  maxUploadSizeBytes: parseInt(process.env.MAX_UPLOAD_SIZE, 10) || 25 * 1024 * 1024,
  maxVoiceRefSizeBytes:
    parseInt(process.env.MAX_VOICE_REF_SIZE, 10) ||
    Math.min(parseInt(process.env.MAX_UPLOAD_SIZE, 10) || 25 * 1024 * 1024, 10 * 1024 * 1024),
  dbPath: resolve(process.env.DB_PATH || './data/bolobrief.db'),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173,https://bolobrief.vercel.app')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
};

export default config;
