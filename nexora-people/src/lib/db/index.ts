import fs from "node:fs";
import path from "node:path";

/** Interface mínima comum a PGlite (embarcado) e node-postgres (produção). */
export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
}

const g = globalThis as unknown as { __nexoraDb?: Promise<Db> };

async function createPg(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 10, ssl: url.includes("sslmode=require") ? { rejectUnauthorized: false } : undefined });
  return {
    query: (sql, params) => pool.query(sql, params as unknown[]) as never,
    exec: async (sql) => { await pool.query(sql); },
    tx: async (fn) => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
        const r = await fn({ query: (s, p) => c.query(s, p as unknown[]) as never });
        await c.query("COMMIT");
        return r;
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    },
  };
}

async function createPglite(dir: string | undefined): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  await pg.waitReady;
  // PGlite é de conexão única: serializamos transações para manter a atomicidade.
  let chain: Promise<unknown> = Promise.resolve();
  return {
    query: (sql, params) => pg.query(sql, params) as never,
    exec: async (sql) => { await pg.exec(sql); },
    tx: (fn) => {
      const run = chain.then(() => pg.transaction((t) => fn({ query: (s, p) => t.query(s, p) as never })));
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

export async function openDb(opts?: { url?: string; dir?: string; memory?: boolean }): Promise<Db> {
  const url = opts?.url ?? process.env.DATABASE_URL;
  const db = url
    ? await createPg(url)
    : await createPglite(opts?.memory ? undefined : (opts?.dir ?? process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite")));
  const schema = fs.readFileSync(path.join(process.cwd(), "src", "lib", "db", "schema.sql"), "utf8");
  await db.exec(schema);
  return db;
}

export function getDb(): Promise<Db> {
  if (!g.__nexoraDb) g.__nexoraDb = openDb();
  return g.__nexoraDb;
}

/** Somente para testes. */
export function setDb(db: Db) {
  g.__nexoraDb = Promise.resolve(db);
}
