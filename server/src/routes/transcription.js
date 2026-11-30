import { Router } from 'express';
import multer from 'multer';
import { mkdirSync, unlinkSync } from 'fs';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import config from '../utils/config.js';
import { shouldUseDemoForSTT, sttClient, demo } from '../services/ai-orchestrator.js';

const router = Router();

mkdirSync(config.uploadDir, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.wav', '.webm', '.mp3', '.ogg', '.m4a', '.flac']);
const ALLOWED_MIMES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/webm',
  'video/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/flac',
  'application/octet-stream',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname || '').toLowerCase() || '.webm';
    cb(null, `stt-${randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = extname(file.originalname || '').toLowerCase();
    if (ALLOWED_EXTENSIONS.has(ext) || ALLOWED_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      const err = new Error(`Unsupported audio format: ${file.mimetype || ext}`);
      err.status = 400;
      err.code = 'INVALID_AUDIO_TYPE';
      cb(err);
    }
  },
});

async function handleTranscribe(req, res, next) {
  const filePath = req.file?.path;
  try {
    const language = req.body?.language || 'en-IN';
    const context = req.body?.context || 'initial';

    if (!req.file) {
      return res.status(400).json({
        error: { message: 'Audio file is required', code: 'MISSING_AUDIO' },
      });
    }

    const useDemo = await shouldUseDemoForSTT();
    if (useDemo) {
      const demoRes = demo.getDemoTranscription(language, context);
      return res.json({
        ...demoRes,
        demo: true,
        notice: 'SraVaani STT service is offline — showing sample transcript for demonstration.',
      });
    }

    const result = await sttClient.transcribe(filePath, language);
    if (!result.success) {
      const demoRes = demo.getDemoTranscription(language, context);
      return res.json({
        ...demoRes,
        demo: true,
        stt_error: result.error,
        notice: 'SraVaani STT service returned an error — falling back to sample transcript.',
      });
    }

    res.json({
      text: result.text,
      language: result.language,
      confidence: result.confidence,
      demo: false,
    });
  } catch (err) {
    next(err);
  } finally {
    // Do not retain uploaded recordings unnecessarily
    if (filePath) {
      try { unlinkSync(filePath); } catch { /* ignore */ }
    }
  }
}

// Support both /api/transcribe and /api/stt/transcribe
router.post('/transcribe', upload.single('audio'), handleTranscribe);
router.post('/stt/transcribe', upload.single('audio'), handleTranscribe);

export default router;
