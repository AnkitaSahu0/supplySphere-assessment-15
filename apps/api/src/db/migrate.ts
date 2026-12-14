import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, execSqlScript } from './client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function runMigrations(): Promise<void> {
  const candidates = [
    new URL('./schema.sql', import.meta.url),
    new URL('../../src/db/schema.sql', import.meta.url),
    path.resolve(__dirname, 'schema.sql'),
    path.resolve(__dirname, '../../src/db/schema.sql'),
    path.resolve(process.cwd(), 'src/db/schema.sql'),
    path.resolve(process.cwd(), 'apps/api/src/db/schema.sql'),
  ];
  const schemaPath = candidates.find((p) => fs.existsSync(p));
  if (!schemaPath) {
    throw new Error(`Unable to locate schema.sql`);
  }
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  await execSqlScript(sql);
  await db.query(
    `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
    ['001_initial_schema'],
  );
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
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
