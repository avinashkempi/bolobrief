import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'fs';
import { dirname } from 'path';
import config from '../utils/config.js';

let db;

/**
 * Initialise the SQLite database and create tables if they don't exist.
 * Returns the DatabaseSync instance.
 */
export function initDatabase() {
  if (db) return db;

  // Ensure data directory exists
  mkdirSync(dirname(config.dbPath), { recursive: true });

  db = new DatabaseSync(config.dbPath);

  // Performance pragmas
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS missing_reviews (
      id TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS missing_review_requests (
      id TEXT PRIMARY KEY,
      review_id TEXT NOT NULL REFERENCES missing_reviews(id) ON DELETE CASCADE,
      fingerprint TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workflow_reviews (
      id TEXT PRIMARY KEY,
      workflow_id TEXT NOT NULL,
      title TEXT NOT NULL,
      input TEXT NOT NULL,
      findings TEXT NOT NULL,
      answers TEXT NOT NULL DEFAULT '{}',
      draft TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      language TEXT DEFAULT 'en-IN',
      status TEXT DEFAULT 'draft' CHECK(status IN ('draft','clarifying','scoped','approved','changed')),
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('initial','clarification','change_request')),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
      content TEXT NOT NULL,
      audio_url TEXT,
      language TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS requirements (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'identified',
      provenance TEXT DEFAULT 'inferred' CHECK(provenance IN ('confirmed','inferred','assumed','client-approved')),
      source_quote TEXT,
      critical_value_type TEXT,
      confirmed_at TEXT,
      source_message_id TEXT REFERENCES messages(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scope_versions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      content TEXT NOT NULL,
      status TEXT DEFAULT 'draft' CHECK(status IN ('draft','approved','superseded')),
      parent_version_id TEXT,
      approved_by TEXT,
      change_request_id TEXT,
      critical_values_confirmed INTEGER DEFAULT 0,
      approved_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(project_id, version)
    );

    CREATE TABLE IF NOT EXISTS change_requests (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      scope_version_id TEXT NOT NULL REFERENCES scope_versions(id),
      baseline_scope_version_id TEXT REFERENCES scope_versions(id),
      original_text TEXT NOT NULL,
      analysis TEXT NOT NULL,
      change_document TEXT,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','deferred')),
      decided_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      id TEXT PRIMARY KEY DEFAULT 'default',
      language TEXT DEFAULT 'en-IN',
      tts_provider TEXT DEFAULT 'auto',
      voice_reference_path TEXT,
      voice_consent INTEGER DEFAULT 0,
      demo_mode INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS investigations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      repository_ref TEXT,
      report TEXT NOT NULL,
      status TEXT DEFAULT 'completed',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS review_links (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      scope_version_id TEXT NOT NULL REFERENCES scope_versions(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      allow_decision INTEGER DEFAULT 1,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS review_responses (
      id TEXT PRIMARY KEY,
      review_link_id TEXT NOT NULL REFERENCES review_links(id) ON DELETE CASCADE,
      reviewer_name TEXT NOT NULL,
      decision TEXT NOT NULL CHECK(decision IN ('approved','changes_requested','comment')),
      comment TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Safe schema migrations for existing SQLite databases
  const migrations = [
    'ALTER TABLE messages ADD COLUMN review_checks TEXT',
    'ALTER TABLE messages ADD COLUMN demo INTEGER',
    'ALTER TABLE messages ADD COLUMN original_transcript TEXT',
    'ALTER TABLE scope_versions ADD COLUMN demo INTEGER',
    'ALTER TABLE user_preferences ADD COLUMN voice_reference_text TEXT',
    "ALTER TABLE requirements ADD COLUMN provenance TEXT DEFAULT 'inferred'",
    'ALTER TABLE requirements ADD COLUMN source_quote TEXT',
    'ALTER TABLE requirements ADD COLUMN critical_value_type TEXT',
    'ALTER TABLE requirements ADD COLUMN confirmed_at TEXT',
    'ALTER TABLE scope_versions ADD COLUMN parent_version_id TEXT',
    'ALTER TABLE scope_versions ADD COLUMN approved_by TEXT',
    'ALTER TABLE scope_versions ADD COLUMN change_request_id TEXT',
    'ALTER TABLE scope_versions ADD COLUMN critical_values_confirmed INTEGER DEFAULT 0',
    'ALTER TABLE change_requests ADD COLUMN baseline_scope_version_id TEXT',
    'ALTER TABLE change_requests ADD COLUMN decided_at TEXT',
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }

  // Migrate change_requests CHECK constraint if an existing DB lacks 'deferred'
  const crTable = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='change_requests'").get();
  if (crTable?.sql && !crTable.sql.includes("'deferred'")) {
    db.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE change_requests_new (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          scope_version_id TEXT NOT NULL REFERENCES scope_versions(id),
          baseline_scope_version_id TEXT REFERENCES scope_versions(id),
          original_text TEXT NOT NULL,
          analysis TEXT NOT NULL,
          change_document TEXT,
          status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','deferred')),
          decided_at TEXT,
          created_at TEXT DEFAULT (datetime('now'))
        );
        INSERT INTO change_requests_new (id, project_id, scope_version_id, baseline_scope_version_id, original_text, analysis, change_document, status, decided_at, created_at)
        SELECT id, project_id, scope_version_id, baseline_scope_version_id, original_text, analysis, change_document, status, decided_at, created_at FROM change_requests;
        DROP TABLE change_requests;
        ALTER TABLE change_requests_new RENAME TO change_requests;
        COMMIT;
      `);
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch { /* ignore */ }
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Seed default user preferences row if missing
  const existing = db.prepare('SELECT id FROM user_preferences WHERE id = ?').get('default');
  if (!existing) {
    db.prepare('INSERT INTO user_preferences (id) VALUES (?)').run('default');
  }

  return db;
}

/**
 * Get the existing database instance. Throws if not initialised.
 */
export function getDb() {
  if (!db) throw new Error('Database not initialised — call initDatabase() first');
  return db;
}

/**
 * Close the database gracefully.
 */
export function closeDatabase() {
  if (db) {
    db.close();
    db = undefined;
  }
}
