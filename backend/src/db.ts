import { Database } from "node-sqlite3-wasm";
import path from "path";
import fs from "fs";
import { DATABASE_URL } from "./config";

const dbDir = path.dirname(DATABASE_URL);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(DATABASE_URL);

// Enable WAL mode for better concurrent read/write performance.
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      api_key_encrypted TEXT,
      canvas_x REAL DEFAULT 0,
      canvas_y REAL DEFAULT 0,
      canvas_scale REAL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cards (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      x REAL NOT NULL DEFAULT 0,
      y REAL NOT NULL DEFAULT 0,
      width REAL NOT NULL DEFAULT 512,
      height REAL NOT NULL DEFAULT 512,
      prompt TEXT NOT NULL DEFAULT '',
      negative_prompt TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'image' CHECK(type IN ('image', 'video')),
      status TEXT NOT NULL DEFAULT 'idle' CHECK(status IN ('idle', 'generating', 'completed', 'failed')),
      progress INTEGER NOT NULL DEFAULT 0,
      result_url TEXT,
      result_b64 TEXT,
      cover_url TEXT,
      error_message TEXT,
      params TEXT NOT NULL DEFAULT '{}',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      source_card_id TEXT NOT NULL,
      target_card_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (source_card_id) REFERENCES cards(id) ON DELETE CASCADE,
      FOREIGN KEY (target_card_id) REFERENCES cards(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_cards_project_id ON cards(project_id);
    CREATE INDEX IF NOT EXISTS idx_cards_status ON cards(status);
    CREATE INDEX IF NOT EXISTS idx_connections_project_id ON connections(project_id);
  `);
}

initSchema();

export interface ProjectRow {
  id: string;
  name: string;
  api_key_encrypted: string | null;
  canvas_x: number;
  canvas_y: number;
  canvas_scale: number;
  created_at: string;
  updated_at: string;
}

export interface CardRow {
  id: string;
  project_id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  prompt: string;
  negative_prompt: string;
  type: "image" | "video";
  status: "idle" | "generating" | "completed" | "failed";
  progress: number;
  result_url: string | null;
  result_b64: string | null;
  cover_url: string | null;
  error_message: string | null;
  params: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ConnectionRow {
  id: string;
  project_id: string;
  source_card_id: string;
  target_card_id: string;
  created_at: string;
}

export function queryAll<T>(sql: string, values?: unknown[]): T[] {
  return db.all(sql, values as never) as unknown as T[];
}

export function queryGet<T>(sql: string, values?: unknown[]): T | undefined {
  const row = db.get(sql, values as never);
  return row ? (row as unknown as T) : undefined;
}

export function queryRun(
  sql: string,
  values?: unknown[]
): { changes: number; lastInsertRowid: number | bigint } {
  if (values) {
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      if (v !== null && typeof v === "object" && !Buffer.isBuffer(v)) {
        console.error(
          `SQLite bind error: value at index ${i} is an unsupported object.`,
          { sql, value: v }
        );
        throw new Error(
          `Unsupported type for binding: "${typeof v}" (param index ${i})`
        );
      }
    }
  }
  return db.run(sql, values as never);
}
