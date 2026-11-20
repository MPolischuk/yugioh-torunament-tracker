import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

// node:sqlite sigue experimental en Node 22.14. El plan usa better-sqlite3 en ese caso.
const migrationsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
const pragmasFile = '000_pragmas.sql';

export function databaseFilePath(dataDir = process.env.DATA_DIR): string {
  const dir = dataDir ?? path.join(process.cwd(), 'data');
  return path.join(dir, 'ygo.sqlite');
}

export function openDatabase(filePath: string): Database.Database {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new Database(filePath);
  applyPragmas(db);
  applyMigrations(db);
  return db;
}

function applyPragmas(db: Database.Database): void {
  db.exec(fs.readFileSync(path.join(migrationsDir, pragmasFile), 'utf8'));
}

function applyMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY,
      applied_at text NOT NULL
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql') && name !== pragmasFile)
    .sort();

  const appliedRows = db.prepare('SELECT filename FROM schema_migrations').all() as Array<{ filename: string }>;
  const applied = new Set(appliedRows.map((row) => row.filename));
  const insert = db.prepare('INSERT INTO schema_migrations (filename, applied_at) VALUES (?, ?)');

  for (const filename of files) {
    if (applied.has(filename)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
    const apply = db.transaction(() => {
      db.exec(sql);
      insert.run(filename, new Date().toISOString());
    });
    apply();
  }
}
