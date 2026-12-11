import { Router } from 'express';
import multer from 'multer';
import { mkdirSync, unlinkSync } from 'fs';
import { extname } from 'path';
import { randomUUID } from 'crypto';
import config from '../utils/config.js';
import { audioFileFilter } from '../utils/audioUpload.js';
import { shouldUseDemoForSTT, sttClient, demo, simulateAiDelay } from '../services/ai-orchestrator.js';

const router = Router();

mkdirSync(config.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname || '').toLowerCase() || '.webm';
    cb(null, `stt-${randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadSizeBytes },
  fileFilter: audioFileFilter,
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
      await simulateAiDelay(2200);
      const demoRes = demo.getDemoTranscription(language, context);
      return res.json({
        ...demoRes,
        demo: true,
      });
    }

    const result = await sttClient.transcribe(filePath, language, req.file.mimetype);
    if (!result.success) {
      return res.status(502).json({
        error: {
          message: result.error || 'Speech-to-text service failed',
          code: 'STT_ERROR',
        },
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
