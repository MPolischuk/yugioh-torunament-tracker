import fs from 'node:fs';
import path from 'node:path';
import { DOMAIN_TABLES } from './domain-tables.ts';
import { isMainModule } from './is-main.ts';

const PAGE_CAP = 100_000;

export type ExportOptions = {
  supabaseUrl: string;
  apiKey: string;
  outDir: string;
  pageSize?: number;
  fetchImpl?: typeof fetch;
};

export async function exportDomainTables(options: ExportOptions): Promise<Array<{ table: string; rows: number }>> {
  const supabaseUrl = options.supabaseUrl.replace(/\/$/, '');
  if (!/^https?:\/\//.test(supabaseUrl)) throw new Error('SUPABASE_URL tiene que ser http o https');
  if (!options.apiKey) throw new Error('Falta la clave de la API');

  const pageSize = options.pageSize ?? 1000;
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error('pageSize tiene que ser un entero positivo');

  const fetchImpl = options.fetchImpl ?? fetch;
  const loaded: Array<{ table: string; rows: unknown[] }> = [];

  for (const table of DOMAIN_TABLES) {
    loaded.push({
      table: table.name,
      rows: await fetchTable(fetchImpl, supabaseUrl, options.apiKey, table.name, pageSize),
    });
  }

  fs.mkdirSync(options.outDir, { recursive: true });
  for (const item of loaded) {
    const target = path.join(options.outDir, `${item.table}.json`);
    const temporary = `${target}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify(item.rows, null, 2)}\n`, 'utf8');
    fs.renameSync(temporary, target);
  }

  return loaded.map((item) => ({ table: item.table, rows: item.rows.length }));
}

async function fetchTable(
  fetchImpl: typeof fetch,
  supabaseUrl: string,
  apiKey: string,
  table: string,
  pageSize: number,
): Promise<unknown[]> {
  const rows: unknown[] = [];

  for (let from = 0; from <= PAGE_CAP; from += pageSize) {
    const response = await fetchImpl(`${supabaseUrl}/rest/v1/${table}?select=*`, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        Range: `${from}-${from + pageSize - 1}`,
      },
    });

    if (response.status === 416) {
      if (from === 0) throw new Error(`No se pudo leer ${table}: HTTP 416`);
      break;
    }

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`No se pudo leer ${table}: HTTP ${response.status} ${body.slice(0, 300)}`);
    }

    const page: unknown = await response.json();
    if (!Array.isArray(page)) throw new Error(`${table}: la respuesta no es una lista`);
    if (page.length > pageSize) throw new Error(`${table}: la API ignoró el rango`);

    rows.push(...page);
    if (page.length < pageSize) break;
    if (from + pageSize > PAGE_CAP) throw new Error(`${table}: demasiadas filas`);
  }

  return rows;
}

async function main(): Promise<void> {
  const supabaseUrl = process.env.SUPABASE_URL;
  const apiKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !apiKey) {
    throw new Error(
      'Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY o SUPABASE_ANON_KEY. El export escribe data/export/<tabla>.json.',
    );
  }

  const outDir = path.resolve(process.argv[2] ?? path.join(process.cwd(), 'data', 'export'));
  const result = await exportDomainTables({ supabaseUrl, apiKey, outDir });
  for (const item of result) console.log(`${item.table}: ${item.rows}`);
  console.log(`Export listo en ${outDir}`);
}

if (isMainModule(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
