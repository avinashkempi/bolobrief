import express from 'express';
import cors from 'cors';
import { mkdirSync, unlinkSync } from 'fs';
import config from './utils/config.js';
import { initDatabase, getDb, closeDatabase } from './db/schema.js';
import { seedDemoData } from './db/seed.js';
import { refreshServiceStatus, isDemoModeForced } from './services/ai-orchestrator.js';
import { getActiveProviderInfo } from './services/llm.js';
import { getActiveSttInfo } from './services/stt-client.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createRateLimiter } from './middleware/rateLimit.js';

import findMissingRouter from './routes/find-missing.js';
import workflowsRouter from './routes/workflows.js';
import projectsRouter from './routes/projects.js';
import transcriptionRouter from './routes/transcription.js';
import conversationsRouter from './routes/conversations.js';
import scopeRouter from './routes/scope.js';
import changesRouter from './routes/changes.js';
import feasibilityRouter from './routes/feasibility.js';
import { projectReviewRouter, publicReviewRouter } from './routes/review.js';
import ttsRouter from './routes/tts.js';
import settingsRouter from './routes/settings.js';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isCorsOriginAllowed(origin, req) {
  if (!origin) return true;
  if (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
    return true;
  }

  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  // Allow same-host requests (e.g. direct requests to the backend's own host:port)
  const reqHost = req?.headers?.host;
  if (reqHost && parsed.host === reqHost) {
    return true;
  }

  // When CORS_ORIGIN is not explicitly overridden, allow any loopback port/IP
  // (covers Vite fallback ports like 5174, preview on 4173, IPv6 ::1, etc.)
  if (!process.env.CORS_ORIGIN && LOOPBACK_HOSTS.has(parsed.hostname)) {
    return true;
  }

  return false;
}

export function createApp() {
  const app = express();

  mkdirSync(config.uploadDir, { recursive: true });
  initDatabase();

  app.use(cors((req, callback) => {
    const origin = req.headers.origin;
    if (isCorsOriginAllowed(origin, req)) {
      return callback(null, { origin: true });
    }
    const err = new Error('Origin not allowed by CORS');
    err.status = 403;
    err.code = 'CORS_FORBIDDEN';
    return callback(err);
  }));
  app.use(express.json({ limit: '10mb' }));

  const apiLimiter = createRateLimiter({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
  });
  app.use('/api', apiLimiter);

  // Health endpoint
  app.get('/api/health', async (_req, res) => {
    const services = await refreshServiceStatus(true);
    res.json({
      status: 'ok',
      services: {
        llm: services.llm,
        stt: services.stt,
        tts: services.tts,
      },
      details: services.details,
      demo_mode: isDemoModeForced() || !services.llm,
    });
  });

  // Delete all local project data (privacy requirement — requires explicit confirmation)
  app.delete('/api/data', (req, res, next) => {
    try {
      const confirmed =
        req.headers['x-confirm-delete'] === 'DELETE_ALL_DATA' ||
        req.body?.confirm === 'DELETE_ALL_DATA';

      if (!confirmed) {
        return res.status(400).json({
          error: {
            message: 'Explicit confirmation is required to delete all local data.',
            code: 'CONFIRMATION_REQUIRED',
          },
        });
      }

      const db = getDb();
      const prefs = db.prepare('SELECT voice_reference_path FROM user_preferences WHERE id = ?').get('default');
      if (prefs?.voice_reference_path) {
        try { unlinkSync(prefs.voice_reference_path); } catch { /* ignore */ }
      }
      db.prepare(`
        UPDATE user_preferences
        SET voice_reference_path = NULL, voice_reference_text = NULL, voice_consent = 0, updated_at = datetime('now')
        WHERE id = 'default'
      `).run();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec('DELETE FROM projects; DELETE FROM workflow_reviews; DELETE FROM missing_reviews; COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      res.json({ cleared: true });
    } catch (err) {
      next(err);
    }
  });

  // Mount routes
  app.use('/api/find-missing', findMissingRouter);
  app.use('/api/workflows', workflowsRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/projects/:projectId/conversations', conversationsRouter);
  app.use('/api/projects/:projectId/scope', scopeRouter);
  app.use('/api/projects/:projectId/changes', changesRouter);
  app.use('/api/projects/:projectId/feasibility', feasibilityRouter);
  app.use('/api/projects/:projectId/review-links', projectReviewRouter);
  app.use('/api/review', publicReviewRouter);
  app.use('/api', transcriptionRouter);
  app.use('/api/tts', ttsRouter);
  app.use('/api/settings', settingsRouter);

  app.use(errorHandler);
  return app;
}

// Start server only when executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const app = createApp();
  const db = getDb();
  if (process.env.SEED_DEMO === 'true') {
    const seedRes = seedDemoData(db);
    if (seedRes.seeded) {
      console.log(`[DB] Seeded initial project: ${seedRes.projectId}`);
    }
  }

  const server = app.listen(config.port, async () => {
    const status = await refreshServiceStatus(true);
    const demoActive = isDemoModeForced() || !status.llm;
    const { provider, model } = getActiveProviderInfo();
    const providerLabel = provider === 'gemini' ? 'Google AI Studio' : 'Groq';
    const sttInfo = getActiveSttInfo();
    const sttLabel = sttInfo.provider === 'local' ? 'SraVaani STT'
      : `${sttInfo.provider === 'gemini' ? 'Google AI Studio' : 'Groq'} STT (${sttInfo.model})`;
    console.log(`\n🚀 BoloBrief API running on http://localhost:${config.port}`);
    console.log(`   ${providerLabel} (${model}): ${status.llm ? '✓ configured' : '✗ no eligible key (demo fallback)'}`);
    console.log(`   ${sttLabel}: ${status.stt ? '✓ connected' : '✗ offline (demo/text fallback)'}`);
    console.log(`   DhVaani TTS:          ${status.tts ? '✓ connected' : '✗ offline (browser fallback)'}`);
    console.log(`   Demo Mode:            ${demoActive ? 'ACTIVE' : 'OFF (Live AI)'}\n`);
  });

  const shutdown = () => {
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
