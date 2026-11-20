import { hash } from 'bcryptjs';

if (process.stdin.isTTY) {
  console.error('Escribí la contraseña y cerrá stdin (Ctrl+Z y Enter en Windows, Ctrl+D en Unix).');
}

const chunks: Buffer[] = [];
for await (const chunk of process.stdin) {
  chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
}

const password = Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
if (!password) {
  console.error('La contraseña llegó vacía.');
  process.exit(1);
}

process.stdout.write(`${await hash(password, 12)}\n`);
