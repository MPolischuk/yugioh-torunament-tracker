import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { compare, hash } from 'bcryptjs';
import type Database from 'better-sqlite3';

export const SESSION_COOKIE = 'session';

const BCRYPT_COST_12 = /^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export const SESSION_MAX_AGE_SECONDS = SESSION_MS / 1000;

export type AdminEnv = {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD_HASH?: string;
};

export type AdminSession = {
  sessionId: string;
  email: string;
};

type AdminRow = {
  id: string;
  email: string;
  password_hash: string;
};

let dummyHash: Promise<string> | undefined;

function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hash('not-a-real-password', 12);
  return dummyHash;
}

export function usesSecureCookie(env: { NODE_ENV?: string } = process.env): boolean {
  return env.NODE_ENV === 'production';
}

export function bootstrapAdmin(db: Database.Database, env: AdminEnv = process.env): boolean {
  const count = db.prepare('SELECT COUNT(*) AS n FROM admins').get() as { n: number };
  if (count.n > 0) return false;

  const email = env.ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  const passwordHash = env.ADMIN_PASSWORD_HASH?.trim() ?? '';
  if (!email || !passwordHash) {
    throw new Error('admins está vacía. Definí ADMIN_EMAIL y ADMIN_PASSWORD_HASH antes de arrancar.');
  }
  if (!BCRYPT_COST_12.test(passwordHash)) {
    throw new Error('ADMIN_PASSWORD_HASH tiene que ser un hash bcrypt de costo 12.');
  }

  db.prepare('INSERT INTO admins (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
    randomUUID(),
    email,
    passwordHash,
    new Date().toISOString(),
  );
  return true;
}

export function purgeExpiredSessions(db: Database.Database, now = new Date().toISOString()): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
}

export function signSessionId(sessionId: string, secret: string): string {
  const mac = createHmac('sha256', secret).update(sessionId).digest('base64url');
  return `${sessionId}.${mac}`;
}

export function sessionIdFromToken(token: string, secret: string): string | null {
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const sessionId = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = createHmac('sha256', secret).update(sessionId).digest('base64url');
  const actualBuf = Buffer.from(mac);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) return null;
  return sessionId;
}

export async function authenticateAdmin(
  db: Database.Database,
  email: string,
  password: string,
): Promise<{ id: string; email: string } | null> {
  const row = db.prepare('SELECT id, email, password_hash FROM admins WHERE email = ?').get(email) as AdminRow | undefined;
  const passwordHash = row?.password_hash ?? (await dummyPasswordHash());
  let matches = false;
  try {
    matches = await compare(password, passwordHash);
  } catch {
    matches = false;
  }
  if (!row || !matches) return null;
  return { id: row.id, email: row.email };
}

export function openSession(db: Database.Database, adminId: string): string {
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_MS).toISOString();
  db.prepare('INSERT INTO sessions (id, admin_id, expires_at) VALUES (?, ?, ?)').run(sessionId, adminId, expiresAt);
  return sessionId;
}

export function readSession(db: Database.Database, secret: string, token: string): AdminSession | null {
  const sessionId = sessionIdFromToken(token, secret);
  if (!sessionId) return null;

  const row = db
    .prepare(
      `SELECT sessions.id AS session_id, sessions.expires_at, admins.email
       FROM sessions
       JOIN admins ON admins.id = sessions.admin_id
       WHERE sessions.id = ?`,
    )
    .get(sessionId) as { session_id: string; expires_at: string; email: string } | undefined;

  const now = new Date().toISOString();
  if (!row || row.expires_at <= now) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return null;
  }

  const expiresAt = new Date(Date.now() + SESSION_MS).toISOString();
  db.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?').run(expiresAt, sessionId);
  return { sessionId, email: row.email };
}

export function destroySession(db: Database.Database, secret: string, token: string): void {
  const sessionId = sessionIdFromToken(token, secret);
  if (!sessionId) return;
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}
