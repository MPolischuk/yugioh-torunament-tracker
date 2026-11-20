import path from 'node:path';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { bootstrapAdmin, purgeExpiredSessions, usesSecureCookie } from './auth.ts';
import { databaseFilePath, openDatabase } from './db.ts';

const sessionSecret = process.env.SESSION_SECRET ?? '';
if (sessionSecret.length < 32) {
  console.error('SESSION_SECRET tiene que tener al menos 32 caracteres.');
  process.exit(1);
}

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT inválido.');
  process.exit(1);
}

try {
  const db = openDatabase(databaseFilePath());
  if (bootstrapAdmin(db)) console.log('Admin inicial creado.');
  purgeExpiredSessions(db);

  const app = createApp(db, {
    sessionSecret,
    distDir: path.resolve('dist'),
    // En HTTP local el browser descarta una cookie Secure. Producción la exige.
    secureCookie: usesSecureCookie(),
  });

  const server = serve({ fetch: app.fetch, hostname: '0.0.0.0', port }, (info) => {
    console.log(`Escuchando en ${info.address}:${info.port}`);
  });
  server.on('error', (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
