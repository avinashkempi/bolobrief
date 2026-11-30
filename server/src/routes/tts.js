import { Router } from 'express';
import { readFileSync, existsSync } from 'fs';
import { getDb } from '../db/schema.js';
import { validateBody } from '../middleware/validate.js';
import { refreshServiceStatus, ttsClient } from '../services/ai-orchestrator.js';

const router = Router();

// GET /api/tts/status
router.get('/status', async (_req, res, next) => {
  try {
    const status = await refreshServiceStatus(true);
    res.json({ available: status.tts, provider: 'dhvaani' });
  } catch (err) {
    next(err);
  }
});

// POST /api/tts/synthesize
router.post('/synthesize', validateBody({
  text: { required: true, type: 'string' },
  language: { type: 'string' },
}), async (req, res, next) => {
  try {
    const { text, language = 'en-IN', reference_audio, reference_text } = req.body;
    let refAudioB64 = reference_audio;
    let refText = reference_text;

    // Use saved user voice reference if consented and available
    if (!refAudioB64) {
      const db = getDb();
      const prefs = db.prepare('SELECT voice_consent, voice_reference_path, voice_reference_text FROM user_preferences WHERE id = ?').get('default');
      if (prefs?.voice_consent && prefs?.voice_reference_path && prefs?.voice_reference_text && existsSync(prefs.voice_reference_path)) {
        refAudioB64 = readFileSync(prefs.voice_reference_path).toString('base64');
        refText = prefs.voice_reference_text;
      }
    }

    const result = await ttsClient.synthesize(text, language, {
      referenceAudio: refAudioB64,
      referenceText: refText,
    });

    if (!result.success) {
      return res.status(503).json({
        error: {
          message: 'TTS service is currently unavailable. Text response is shown above.',
          code: 'TTS_UNAVAILABLE',
          details: result.error,
        },
      });
    }

    res.setHeader('Content-Type', result.contentType || 'audio/wav');
    res.send(result.audio);
  } catch (err) {
    next(err);
  }
});

export default router;
