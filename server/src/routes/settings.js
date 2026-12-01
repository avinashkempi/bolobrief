import { Router } from 'express';
import multer from 'multer';
import { mkdirSync, unlinkSync } from 'fs';
import { extname } from 'path';
import { getDb } from '../db/schema.js';
import config from '../utils/config.js';
import { audioFileFilter } from '../utils/audioUpload.js';
import { refreshServiceStatus, isDemoModeForced } from '../services/ai-orchestrator.js';

const router = Router();

mkdirSync(config.uploadDir, { recursive: true });

const voiceUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, config.uploadDir),
    filename: (_req, file, cb) => {
      const ext = extname(file.originalname || '').toLowerCase() || '.wav';
      cb(null, `voice-ref-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: config.maxVoiceRefSizeBytes },
  fileFilter: audioFileFilter,
});

// GET /api/settings
router.get('/', async (_req, res, next) => {
  try {
    const db = getDb();
    const prefs = db.prepare('SELECT * FROM user_preferences WHERE id = ?').get('default');
    const services = await refreshServiceStatus(true);
    const demoActive = isDemoModeForced() || !services.ollama;

    res.json({
      preferences: {
        ...prefs,
        voice_consent: Boolean(prefs?.voice_consent),
        demo_mode: Boolean(prefs?.demo_mode),
        has_voice_reference: Boolean(prefs?.voice_reference_path),
      },
      services: {
        ollama: services.ollama,
        stt: services.stt,
        tts: services.tts,
      },
      details: services.details,
      demo_active: demoActive,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings
router.put('/', (req, res, next) => {
  try {
    const db = getDb();
    const current = db.prepare('SELECT * FROM user_preferences WHERE id = ?').get('default');

    const language = req.body.language ?? current.language;
    const tts_provider = req.body.tts_provider ?? current.tts_provider;
    const voice_consent = req.body.voice_consent !== undefined ? (req.body.voice_consent ? 1 : 0) : current.voice_consent;
    const demo_mode = req.body.demo_mode !== undefined ? (req.body.demo_mode ? 1 : 0) : current.demo_mode;
    const voice_reference_text = req.body.voice_reference_text ?? current.voice_reference_text;

    db.prepare(`
      UPDATE user_preferences
      SET language = ?, tts_provider = ?, voice_consent = ?, demo_mode = ?, voice_reference_text = ?, updated_at = datetime('now')
      WHERE id = 'default'
    `).run(language, tts_provider, voice_consent, demo_mode, voice_reference_text);

    const updated = db.prepare('SELECT * FROM user_preferences WHERE id = ?').get('default');
    res.json({
      preferences: {
        ...updated,
        voice_consent: Boolean(updated.voice_consent),
        demo_mode: Boolean(updated.demo_mode),
        has_voice_reference: Boolean(updated.voice_reference_path),
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/settings/voice-reference — upload 3-10s reference recording with explicit consent
router.post('/voice-reference', voiceUpload.single('audio'), (req, res, next) => {
  try {
    const db = getDb();
    const consent = req.body.consent === 'true' || req.body.consent === '1' || req.body.consent === true;
    const transcript = (req.body.transcript || '').trim();

    if (!consent) {
      if (req.file?.path) { try { unlinkSync(req.file.path); } catch { /* ignore */ } }
      return res.status(400).json({
        error: { message: 'Explicit voice cloning consent is required before saving a reference recording.', code: 'CONSENT_REQUIRED' },
      });
    }

    if (!req.file || !transcript) {
      if (req.file?.path) { try { unlinkSync(req.file.path); } catch { /* ignore */ } }
      return res.status(400).json({
        error: { message: 'Both an audio file and matching reference transcript are required.', code: 'VALIDATION_ERROR' },
      });
    }

    const current = db.prepare('SELECT voice_reference_path FROM user_preferences WHERE id = ?').get('default');
    if (current?.voice_reference_path && current.voice_reference_path !== req.file.path) {
      try { unlinkSync(current.voice_reference_path); } catch { /* ignore */ }
    }

    db.prepare(`
      UPDATE user_preferences
      SET voice_reference_path = ?, voice_reference_text = ?, voice_consent = 1, updated_at = datetime('now')
      WHERE id = 'default'
    `).run(req.file.path, transcript);

    res.json({ saved: true, transcript });
  } catch (err) {
    next(err);
  }
});

export default router;
