import fs from 'node:fs';
import path from 'node:path';
import { db, execSqlScript } from './client.js';

export async function runMigrations(): Promise<void> {
  const candidates = [
    path.resolve(__dirname, 'schema.sql'),
    path.resolve(__dirname, '../../src/db/schema.sql'),
    path.resolve(process.cwd(), 'src/db/schema.sql'),
    path.resolve(process.cwd(), 'apps/api/src/db/schema.sql'),
  ];
  const schemaPath = candidates.find((p) => fs.existsSync(p));
  if (!schemaPath) {
    throw new Error(`Unable to locate schema.sql in: ${candidates.join(', ')}`);
  }
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  await execSqlScript(sql);
  await db.query(
    `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
    ['001_initial_schema'],
  );
}

const isDirectRun = typeof require !== 'undefined' && require.main === module;
if (isDirectRun) {
  runMigrations()
    .then(() => {
      console.log('[db] Migrations applied successfully');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[db] Migration failed:', err);
      process.exit(1);
    });
}
