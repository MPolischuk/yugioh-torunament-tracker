import { databaseFilePath, openDatabase } from './db.ts';
import { isMainModule } from './is-main.ts';
import { colorizeReport, formatReport, verificationExitCode, verifyDatabase } from './verify-export.ts';

function main(): void {
  const filePath = databaseFilePath();
  const db = openDatabase(filePath);
  try {
    const checks = verifyDatabase(db);
    process.stdout.write(colorizeReport(formatReport(checks)));
    process.exitCode = verificationExitCode(checks);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

if (isMainModule(import.meta.url)) main();
