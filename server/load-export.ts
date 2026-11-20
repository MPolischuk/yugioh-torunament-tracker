import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { DOMAIN_TABLES, type DomainColumn, type DomainTable } from './domain-tables.ts';

export type SqlValue = string | number | null;

export function normalizeCell(column: DomainColumn, value: unknown, label: string): SqlValue {
  if (value === null) return null;

  switch (column.kind) {
    case 'text':
      if (typeof value !== 'string') throw new Error(`${label}: se esperaba texto`);
      return value;
    case 'integer':
      return toInteger(value, label);
    case 'boolean':
      return toBooleanInt(value, label);
    case 'timestamp':
      if (typeof value !== 'string') throw new Error(`${label}: se esperaba una fecha`);
      return toIsoUtc(value, label);
    case 'date':
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error(`${label}: se esperaba una fecha YYYY-MM-DD`);
      }
      return value;
    case 'json':
      return toJsonText(value, label);
    default:
      throw new Error(`${label}: tipo desconocido`);
  }
}

export function loadExport(db: Database.Database, exportDir: string): { rows: number; tables: number } {
  const foreignKeys = db.pragma('foreign_keys', { simple: true });
  if (foreignKeys !== 1) throw new Error('La carga exige foreign_keys = ON');

  const payload = DOMAIN_TABLES.map((table) => ({
    table,
    rows: readTable(exportDir, table.name),
  }));

  const apply = db.transaction(() => {
    for (const table of [...DOMAIN_TABLES].reverse()) {
      db.prepare(`DELETE FROM ${ident(table.name)}`).run();
    }

    let rows = 0;
    for (const item of payload) {
      if (item.rows.length === 0) continue;
      const statement = db.prepare(insertSql(item.table));
      item.rows.forEach((row, index) => {
        statement.run(normalizeRow(item.table, row, index));
        rows += 1;
      });
    }
    return rows;
  });

  return { rows: apply(), tables: payload.length };
}

function readTable(exportDir: string, tableName: string): Array<Record<string, unknown>> {
  const filePath = path.join(exportDir, `${tableName}.json`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Falta ${tableName}.json en ${exportDir}`);
  }

  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`${tableName}.json: se esperaba una lista`);

  return parsed.map((row, index) => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`${tableName}.json: la fila ${index} no es un objeto`);
    }
    return row as Record<string, unknown>;
  });
}

function normalizeRow(table: DomainTable, row: Record<string, unknown>, index: number): Record<string, SqlValue> {
  const normalized: Record<string, SqlValue> = {};
  for (const column of table.columns) {
    const label = `${table.name}.${column.name} fila ${index}`;
    if (!Object.prototype.hasOwnProperty.call(row, column.name)) {
      throw new Error(`${label}: falta la columna`);
    }
    normalized[column.name] = normalizeCell(column, row[column.name], label);
  }
  return normalized;
}

function insertSql(table: DomainTable): string {
  const names = table.columns.map((column) => ident(column.name));
  const params = table.columns.map((column) => `@${column.name}`);
  return `INSERT INTO ${ident(table.name)} (${names.join(', ')}) VALUES (${params.join(', ')})`;
}

function ident(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Identificador inválido: ${name}`);
  return `"${name}"`;
}

function toInteger(value: unknown, label: string): number {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return Number(value);
  throw new Error(`${label}: se esperaba un entero`);
}

function toBooleanInt(value: unknown, label: string): number {
  if (value === true || value === 1) return 1;
  if (value === false || value === 0) return 0;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    if (text === 'true' || text === 't' || text === '1') return 1;
    if (text === 'false' || text === 'f' || text === '0') return 0;
  }
  throw new Error(`${label}: se esperaba un booleano`);
}

function toIsoUtc(value: string, label: string): string {
  let text = value.trim().replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T');
  text = text.replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  text = text.replace(/([+-]\d{2})$/, '$1:00');
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) throw new Error(`${label}: fecha inválida (${value})`);
  return parsed.toISOString();
}

function toJsonText(value: unknown, label: string): string {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (parsed === null || typeof parsed !== 'object') throw new Error('json');
    return JSON.stringify(parsed);
  } catch {
    throw new Error(`${label}: se esperaba JSON`);
  }
}
