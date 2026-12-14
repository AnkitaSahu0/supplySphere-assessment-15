import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { env } from '../config/env.js';

export interface DbQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbExecutor {
  query<T extends QueryResultRow = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<DbQueryResult<T>>;
}

let pool: Pool | null = null;
let pglite: PGlite | null = null;
let pgliteInitPromise: Promise<PGlite> | null = null;
let txMutex: Promise<void> = Promise.resolve();

function normalizeParams(params?: unknown[]): unknown[] {
  if (!params) return [];
  return params.map((p) => {
    if (p instanceof Date) return p.toISOString();
    return p;
  });
}

async function getPglite(): Promise<PGlite> {
  if (pglite) return pglite;
  if (!pgliteInitPromise) {
    pgliteInitPromise = (async () => {
      const targetDir = env.nodeEnv === 'test' ? 'memory://' : env.pgDataDir;
      if (targetDir !== 'memory://') {
        fs.mkdirSync(path.dirname(targetDir), { recursive: true });
      }
      const instance = targetDir === 'memory://' ? new PGlite() : new PGlite(targetDir);
      await instance.waitReady;
      pglite = instance;
      return instance;
    })();
  }
  return pgliteInitPromise;
}

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: env.databaseUrl,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }
  return pool;
}

export const db: DbExecutor = {
  async query<T extends QueryResultRow = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<DbQueryResult<T>> {
    const cleanParams = normalizeParams(params);
    if (env.databaseUrl) {
      const res = await getPool().query<T>(sql, cleanParams);
      return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
    }
    const pg = await getPglite();
    const res = await pg.query<T>(sql, cleanParams);
    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
  },
};

export async function execSqlScript(sqlScript: string): Promise<void> {
  if (env.databaseUrl) {
    await getPool().query(sqlScript);
    return;
  }
  const pg = await getPglite();
  await pg.exec(sqlScript);
}

export async function withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
  if (env.databaseUrl) {
    const client: PoolClient = await getPool().connect();
    try {
      await client.query('BEGIN');
      const executor: DbExecutor = {
        async query<R extends QueryResultRow = Record<string, unknown>>(
          sql: string,
          params?: unknown[],
        ) {
          const res = await client.query<R>(sql, normalizeParams(params));
          return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
        },
      };
      const result = await fn(executor);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // Serialize transactions on single-connection embedded PostgreSQL to guarantee ACID isolation
  const previous = txMutex;
  let release!: () => void;
  txMutex = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;

  const pg = await getPglite();
  try {
    await pg.query('BEGIN');
    const executor: DbExecutor = {
      async query<R extends QueryResultRow = Record<string, unknown>>(
        sql: string,
        params?: unknown[],
      ) {
        const res = await pg.query<R>(sql, normalizeParams(params));
        return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
      },
    };
    const result = await fn(executor);
    await pg.query('COMMIT');
    return result;
  } catch (err) {
    await pg.query('ROLLBACK');
    throw err;
  } finally {
    release();
  }
}

export async function checkDbHealth(): Promise<boolean> {
  try {
    await db.query('SELECT 1 AS ok');
    return true;
  } catch {
    return false;
  }
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (pglite) {
    await pglite.close();
    pglite = null;
    pgliteInitPromise = null;
  }
}
