import type { Context } from 'hono';
import { SqliteError } from 'better-sqlite3';

export class HttpError extends Error {
  readonly status: 400 | 401 | 404 | 409;

  constructor(status: 400 | 401 | 404 | 409, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export function send(c: Context, body: unknown, status: 200 | 400 | 401 | 404 | 409 | 500 = 200) {
  return c.json(body, status, { 'Cache-Control': 'no-store' });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function readJson(c: Context): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new HttpError(400, 'El cuerpo tiene que ser JSON.');
  }
  if (!isRecord(body)) throw new HttpError(400, 'El cuerpo tiene que ser un objeto JSON.');
  return body;
}

export function rethrowConstraint(error: unknown): never {
  if (error instanceof HttpError) throw error;
  if (error instanceof SqliteError) {
    if (
      error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
      error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' ||
      (error.code === 'SQLITE_CONSTRAINT' && /UNIQUE|PRIMARY KEY/i.test(error.message))
    ) {
      throw new HttpError(409, 'Ese registro ya existe.');
    }
    if (error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' || (error.code === 'SQLITE_CONSTRAINT' && /FOREIGN KEY/i.test(error.message))) {
      throw new HttpError(409, 'No se puede completar porque choca con datos relacionados.');
    }
    if (error.code === 'SQLITE_CONSTRAINT_CHECK' || (error.code === 'SQLITE_CONSTRAINT' && /CHECK/i.test(error.message))) {
      throw new HttpError(400, 'Los datos no cumplen las reglas de la base.');
    }
  }
  throw error instanceof Error ? error : new Error('Error interno');
}

export function requiredText(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string') throw new HttpError(400, `${label} tiene que ser texto.`);
  const trimmed = value.trim();
  if (!trimmed) throw new HttpError(400, `${label} es obligatorio.`);
  if (trimmed.length > max) throw new HttpError(400, `${label} es demasiado largo.`);
  return trimmed;
}

export function optionalText(value: unknown, label: string, max: number): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new HttpError(400, `${label} tiene que ser texto.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new HttpError(400, `${label} es demasiado largo.`);
  return trimmed;
}

export function requiredInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new HttpError(400, `${label} tiene que ser un entero.`);
  }
  return value;
}

export function requiredId(value: unknown, label: string): string {
  return requiredText(value, label, 80);
}

export function dateText(value: unknown, label: string): string {
  const text = requiredText(value, label, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new HttpError(400, `${label} tiene que ser una fecha.`);
  return text;
}

export function oneOf<T extends string>(value: unknown, label: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new HttpError(400, `${label} no es válido.`);
  }
  return value as T;
}
