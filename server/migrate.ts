import { databaseFilePath, openDatabase } from './db.ts';

const filePath = databaseFilePath();
const db = openDatabase(filePath);

const tables = db
  .prepare(
    `SELECT name
     FROM sqlite_master
     WHERE type = 'table'
       AND name NOT LIKE 'sqlite_%'
       AND name != 'schema_migrations'
     ORDER BY name`,
  )
  .all() as Array<{ name: string }>;

let rows = 0;
for (const table of tables) {
  const count = db.prepare(`SELECT COUNT(*) AS n FROM "${table.name}"`).get() as { n: number };
  rows += count.n;
}

console.log(`SQLite listo: ${filePath}`);
console.log(`${tables.length} tablas: ${tables.map((table) => table.name).join(', ')}`);
console.log(`${rows} filas de dominio`);
db.close();
