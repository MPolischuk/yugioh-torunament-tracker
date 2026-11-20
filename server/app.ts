import fs from 'node:fs';
import path from 'node:path';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type Database from 'better-sqlite3';
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  authenticateAdmin,
  destroySession,
  openSession,
  readSession,
  signSessionId,
  type AdminSession,
} from './auth.ts';
import { registerReads } from './reads.ts';
import { registerWrites } from './writes.ts';
const INVALID_LOGIN = 'Email o contraseña incorrectos';

const MIME: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

export type AppOptions = {
  sessionSecret: string;
  distDir?: string;
  secureCookie?: boolean;
};

type StaticHit = { kind: 'file'; filePath: string } | { kind: 'invalid' } | { kind: 'missing' };

export function locateStaticFile(distDir: string, pathname: string): StaticHit {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { kind: 'invalid' };
  }

  const root = path.resolve(distDir);
  const relative = decoded.replace(/^[/\\]+/, '');
  if (!relative) {
    const indexFile = path.join(root, 'index.html');
    return fs.existsSync(indexFile) ? { kind: 'file', filePath: indexFile } : { kind: 'missing' };
  }

  const parts = relative.split(/[/\\]+/).filter(Boolean);
  if (parts.includes('..')) return { kind: 'invalid' };

  const candidate = path.resolve(root, ...parts);
  const rel = path.relative(root, candidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return { kind: 'invalid' };

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return { kind: 'file', filePath: candidate };
  }

  const indexFile = path.join(root, 'index.html');
  return fs.existsSync(indexFile) ? { kind: 'file', filePath: indexFile } : { kind: 'missing' };
}

function cookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: 'Lax' as const,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

function json(c: Context, body: unknown, status: 200 | 401 | 404 | 500 = 200) {
  return c.json(body, status, { 'Cache-Control': 'no-store' });
}

async function readCredentials(c: Context): Promise<{ email: string; password: string } | null> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return null;
  }
  if (!body || typeof body !== 'object') return null;
  const record = body as { email?: unknown; password?: unknown };
  if (typeof record.email !== 'string' || typeof record.password !== 'string') return null;
  const email = record.email.trim().toLowerCase();
  if (!email || email.length > 320 || !record.password || record.password.length > 1024) return null;
  return { email, password: record.password };
}

export function createApp(db: Database.Database, options: AppOptions): Hono {
  if (options.sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET tiene que tener al menos 32 caracteres.');
  }

  const secure = options.secureCookie ?? false;
  const distDir = options.distDir;
  const staticRoot =
    distDir && fs.existsSync(path.join(distDir, 'index.html')) ? path.resolve(distDir) : undefined;
  const app = new Hono();

  function applySessionCookie(c: Context, session: AdminSession): void {
    setCookie(c, SESSION_COOKIE, signSessionId(session.sessionId, options.sessionSecret), cookieOptions(secure));
  }

  function clearSessionCookie(c: Context): void {
    deleteCookie(c, SESSION_COOKIE, {
      path: '/',
      secure,
      sameSite: 'Lax',
      httpOnly: true,
    });
  }

  app.get('/api/health', (c) => {
    db.prepare('SELECT 1 AS ok').get();
    return json(c, { ok: true });
  });

  app.post('/api/auth/login', async (c) => {
    const credentials = await readCredentials(c);
    if (!credentials) return json(c, { error: INVALID_LOGIN }, 401);

    const admin = await authenticateAdmin(db, credentials.email, credentials.password);
    if (!admin) return json(c, { error: INVALID_LOGIN }, 401);

    const sessionId = openSession(db, admin.id);
    applySessionCookie(c, { sessionId, email: admin.email });
    return json(c, { email: admin.email });
  });

  app.post('/api/auth/logout', (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) destroySession(db, options.sessionSecret, token);
    clearSessionCookie(c);
    return json(c, { ok: true });
  });

  app.get('/api/auth/me', (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (!token) return json(c, { error: 'No autenticado' }, 401);

    const session = readSession(db, options.sessionSecret, token);
    if (!session) {
      clearSessionCookie(c);
      return json(c, { error: 'No autenticado' }, 401);
    }

    applySessionCookie(c, session);
    return json(c, { email: session.email });
  });

  registerReads(app, db);
  registerWrites(app, db, { sessionSecret: options.sessionSecret, secureCookie: secure });

  app.all('/api/*', (c) => json(c, { error: 'No encontrado' }, 404));

  if (staticRoot) {
    app.get('*', (c) => {
      const hit = locateStaticFile(staticRoot, new URL(c.req.url).pathname);
      if (hit.kind === 'invalid') return c.text('Solicitud inválida', 400);
      if (hit.kind === 'missing') return c.notFound();
      const type = MIME[path.extname(hit.filePath).toLowerCase()] ?? 'application/octet-stream';
      return c.body(fs.readFileSync(hit.filePath), 200, { 'Content-Type': type });
    });
  }

  app.onError((error, c) => {
    console.error(error);
    return json(c, { error: 'Error interno' }, 500);
  });

  return app;
}
