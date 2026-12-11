import { Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DbResult {
  rows: any[];
  rowCount: number | null;
}

export interface DbClient {
  query(text: string, params?: unknown[]): Promise<DbResult>;
  release(): void;
}

export interface Db {
  query(text: string, params?: unknown[]): Promise<DbResult>;
  connect(): Promise<DbClient>;
}

let impl: Db | null = null;
export let storageMode: 'postgres' | 'embedded' = 'embedded';

function getImpl(): Db {
  if (!impl) throw new Error('Database is not initialised yet');
  return impl;
}

/** Lazy facade so the rest of the code can keep using `pool.query` / `pool.connect`. */
export const pool: Db = {
  query: (text, params) => getImpl().query(text, params),
  connect: () => getImpl().connect()
};

class Mutex {
  private tail: Promise<void> = Promise.resolve();
  async acquire(): Promise<() => void> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => (release = resolve));
    const prev = this.tail;
    this.tail = prev.then(() => next);
    await prev;
    return release;
  }
}

function readInitSql(): string {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  return fs.readFileSync(path.resolve(__dirname, '../sql/001_init.sql'), 'utf8');
}

async function createEmbedded(): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR || path.resolve(process.cwd(), 'data/pgdata');
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  await db.exec(readInitSql());
  const lock = new Mutex();

  const run = async (text: string, params?: unknown[]): Promise<DbResult> => {
    const res: any = await db.query(text, params as any[]);
    const rows: any[] = res.rows ?? [];
    const isRead = /^\s*(select|with)\b/i.test(text) || /\breturning\b/i.test(text);
    return { rows, rowCount: isRead ? rows.length : (res.affectedRows ?? rows.length) };
  };

  return {
    async query(text, params) {
      const release = await lock.acquire();
      try {
        return await run(text, params);
      } finally {
        release();
      }
    },
    async connect() {
      const release = await lock.acquire();
      let released = false;
      return {
        query: (text, params) => run(text, params),
        release: () => {
          if (!released) {
            released = true;
            release();
          }
        }
      };
    }
  };
}

export async function initDatabase(): Promise<void> {
  if (process.env.DATABASE_URL) {
    const pg = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    await pg.query(readInitSql());
    impl = pg as unknown as Db;
    storageMode = 'postgres';
    console.log('Database: external PostgreSQL');
  } else {
    impl = await createEmbedded();
    storageMode = 'embedded';
    console.warn(
      'Database: embedded (PGlite). Zero-config, but data is lost when the host wipes its disk. ' +
        'Set DATABASE_URL to a free Neon/Supabase Postgres to keep accounts permanently.'
    );
  }
}
