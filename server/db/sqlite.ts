import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

let dbInstance: DatabaseSync | null = null;

export function getDatabase(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = process.env.SQLITE_DB_PATH || path.resolve(process.cwd(), 'data', 'datatrace.db');
  const dir = path.dirname(dbPath);
  if (dbPath !== ':memory:' && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      incident_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      change_description TEXT NOT NULL,
      change_type TEXT NOT NULL,
      source_system TEXT NOT NULL,
      field_or_column TEXT NOT NULL,
      affected_services_json TEXT NOT NULL,
      failure_mode TEXT NOT NULL,
      fix_attempted TEXT NOT NULL,
      worked INTEGER NOT NULL,
      time_to_resolve_minutes INTEGER NOT NULL,
      lessons_learned TEXT NOT NULL,
      created_at TEXT NOT NULL,
      tags_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analyses (
      analysis_id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      source_system TEXT NOT NULL,
      field_or_column TEXT NOT NULL,
      classification TEXT NOT NULL,
      overall_risk TEXT NOT NULL,
      confidence_score REAL NOT NULL,
      memory_backend TEXT NOT NULL,
      outcome_recorded INTEGER NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL
    );
  `);

  dbInstance = db;
  return db;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
