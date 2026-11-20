import path from 'node:path';
import { databaseFilePath, openDatabase } from './db.ts';
import { isMainModule } from './is-main.ts';
import { loadExport } from './load-export.ts';

function main(): void {
  const exportDir = path.resolve(process.argv[2] ?? path.join(process.cwd(), 'data', 'export'));
  const filePath = databaseFilePath();
  const db = openDatabase(filePath);
  try {
    const result = loadExport(db, exportDir);
    console.log(`Carga confirmada en ${filePath}`);
    console.log(`${result.rows} filas de dominio en ${result.tables} tablas. Los admins no se modifican.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

if (isMainModule(import.meta.url)) main();
