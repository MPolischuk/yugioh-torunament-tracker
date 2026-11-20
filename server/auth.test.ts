import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { hash } from 'bcryptjs';
import type { Hono } from 'hono';
import type Database from 'better-sqlite3';
import { createApp, locateStaticFile } from './app.ts';
import { bootstrapAdmin, usesSecureCookie } from './auth.ts';
import { openDatabase } from './db.ts';

const SECRET = 'test-session-secret-32-characters!';
const EMAIL = 'admin@example.com';
const PASSWORD = 'clave-correcta';

let passwordHash = '';

test.before(async () => {
  passwordHash = await hash(PASSWORD, 12);
});

function withApp(
  fn: (ctx: { db: Database.Database; app: Hono; dir: string }) => Promise<void>,
  options?: { distDir?: string; secureCookie?: boolean },
): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ygo-auth-'));
  const db = openDatabase(path.join(dir, 'ygo.sqlite'));
  const app = createApp(db, {
    sessionSecret: SECRET,
    distDir: options?.distDir,
    secureCookie: options?.secureCookie ?? false,
  });
  return fn({ db, app, dir }).finally(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

function setCookies(response: Response): string[] {
  return response.headers.getSetCookie();
}

function sessionPair(response: Response): string | undefined {
  return setCookies(response)
    .map((header) => header.split(';')[0] ?? '')
    .find((pair) => pair.startsWith('session='));
}

function cookieAttributes(response: Response): string[] {
  const header = setCookies(response).find((value) => value.startsWith('session='));
  if (!header) return [];
  return header
    .split(';')
    .slice(1)
    .map((part) => part.trim().toLowerCase());
}

function login(app: Hono, email: string, password: string): Promise<Response> {
  return Promise.resolve(
    app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  );
}

test('GET /api/health responde 200 con la base abierta', async () => {
  await withApp(async ({ app }) => {
    const response = await app.request('/api/health');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  });
});

test('el bootstrap crea un admin y no pisa uno existente', async () => {
  await withApp(async ({ db }) => {
    assert.throws(() => bootstrapAdmin(db, {}), /ADMIN_EMAIL/);
    assert.throws(
      () => bootstrapAdmin(db, { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD_HASH: '$2b$10$no-es-costo-doce' }),
      /costo 12/,
    );

    const created = bootstrapAdmin(db, { ADMIN_EMAIL: 'Admin@Example.com', ADMIN_PASSWORD_HASH: passwordHash });
    assert.equal(created, true);
    const first = db.prepare('SELECT email, password_hash FROM admins').get();

    const otherHash = await hash('otra-clave-distinta', 12);
    const again = bootstrapAdmin(db, { ADMIN_EMAIL: 'otro@example.com', ADMIN_PASSWORD_HASH: otherHash });
    assert.equal(again, false);
    assert.deepEqual(db.prepare('SELECT email, password_hash FROM admins').get(), first);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM admins').get() as { n: number }).n, 1);
  });
});

test('la cookie es Secure solo en producción', () => {
  assert.equal(usesSecureCookie({ NODE_ENV: 'production' }), true);
  assert.equal(usesSecureCookie({ NODE_ENV: 'development' }), false);
  assert.equal(usesSecureCookie({}), false);
});

test('un login correcto deja sesión y uno incorrecto no', async () => {
  await withApp(async ({ db, app }) => {
    bootstrapAdmin(db, { ADMIN_EMAIL: 'Admin@Example.com', ADMIN_PASSWORD_HASH: passwordHash });

    const bad = await login(app, EMAIL, 'clave-mala');
    assert.equal(bad.status, 401);
    assert.deepEqual(await bad.json(), { error: 'Email o contraseña incorrectos' });
    assert.equal(setCookies(bad).length, 0);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number }).n, 0);

    const unknown = await login(app, 'nadie@example.com', PASSWORD);
    assert.equal(unknown.status, 401);
    assert.deepEqual(await unknown.json(), { error: 'Email o contraseña incorrectos' });
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number }).n, 0);

    const anon = await app.request('/api/auth/me');
    assert.equal(anon.status, 401);

    const good = await login(app, 'Admin@Example.com', PASSWORD);
    assert.equal(good.status, 200);
    assert.deepEqual(await good.json(), { email: EMAIL });
    const attributes = cookieAttributes(good);
    assert.ok(attributes.includes('httponly'));
    assert.ok(attributes.includes('samesite=lax'));
    assert.ok(attributes.includes('path=/'));
    assert.ok(attributes.includes('max-age=2592000'));
    assert.equal(attributes.includes('secure'), false);

    const pair = sessionPair(good);
    assert.ok(pair);
    const me = await app.request('/api/auth/me', { headers: { cookie: pair } });
    assert.equal(me.status, 200);
    assert.deepEqual(await me.json(), { email: EMAIL });

    const before = db.prepare('SELECT expires_at FROM sessions').get() as { expires_at: string };
    db.prepare('UPDATE sessions SET expires_at = ?').run(new Date(Date.now() + 60_000).toISOString());
    const renewed = await app.request('/api/auth/me', { headers: { cookie: pair } });
    assert.equal(renewed.status, 200);
    const after = db.prepare('SELECT expires_at FROM sessions').get() as { expires_at: string };
    assert.ok(after.expires_at > before.expires_at);

    const logout = await app.request('/api/auth/logout', {
      method: 'POST',
      headers: { cookie: pair },
    });
    assert.equal(logout.status, 200);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number }).n, 0);
    const afterLogout = await app.request('/api/auth/me', { headers: { cookie: pair } });
    assert.equal(afterLogout.status, 401);
  });
});

test('una sesión vencida no autentica y la cookie de producción lleva Secure', async () => {
  await withApp(
    async ({ db, app }) => {
      bootstrapAdmin(db, { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD_HASH: passwordHash });
      const good = await login(app, EMAIL, PASSWORD);
      assert.ok(cookieAttributes(good).includes('secure'));
      const pair = sessionPair(good);
      assert.ok(pair);

      db.prepare('UPDATE sessions SET expires_at = ?').run('2000-01-01T00:00:00.000Z');
      const me = await app.request('/api/auth/me', { headers: { cookie: pair } });
      assert.equal(me.status, 401);
      assert.equal((db.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number }).n, 0);
    },
    { secureCookie: true },
  );
});

test('sirve dist y no tapa /api con index.html', async () => {
  const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ygo-dist-'));
  fs.mkdirSync(path.join(distDir, 'assets'));
  fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><title>ygo</title>');
  fs.writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log("ygo")');
  try {
    await withApp(async ({ app }) => {
      const home = await app.request('/');
      assert.equal(home.status, 200);
      assert.match(home.headers.get('content-type') ?? '', /text\/html/);
      assert.match(await home.text(), /ygo/);

      const asset = await app.request('/assets/app.js');
      assert.equal(asset.status, 200);
      assert.match(await asset.text(), /console.log/);

      const spa = await app.request('/players');
      assert.equal(spa.status, 200);
      assert.match(await spa.text(), /<!doctype html>/);

      const health = await app.request('/api/health');
      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { ok: true });

      const missingApi = await app.request('/api/no-existe');
      assert.equal(missingApi.status, 404);
      assert.deepEqual(await missingApi.json(), { error: 'No encontrado' });
    }, { distDir });

    assert.equal(locateStaticFile(distDir, '/%2e%2e/package.json').kind, 'invalid');
  } finally {
    fs.rmSync(distDir, { recursive: true, force: true });
  }
});

test('sin dist, una ruta de la app no sirve HTML', async () => {
  await withApp(async ({ app }) => {
    const response = await app.request('/players');
    assert.equal(response.status, 404);
  });
});

test('SESSION_SECRET corto no arranca la app', async () => {
  await withApp(async ({ db }) => {
    assert.throws(() => createApp(db, { sessionSecret: 'corto' }), /SESSION_SECRET/);
  });
});
