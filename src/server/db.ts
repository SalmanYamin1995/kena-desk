import { Pool, type PoolClient } from "pg";

export interface Db {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Commits if `run` resolves, rolls back if it throws. */
  tx<T>(run: (db: Db) => Promise<T>): Promise<T>;
}

const on = (client: Pool | PoolClient) => async <T>(sql: string, params?: unknown[]) =>
  (await client.query(sql, params)).rows as T[];

export function pgDb(url: string): Db {
  const pool = new Pool({ connectionString: url, connectionTimeoutMillis: 5000 });
  // An idle connection dropping must not crash the server.
  pool.on("error", (error) => console.error("Postgres connection lost", error.message));
  return {
    query: on(pool),
    async tx(run) {
      const client = await pool.connect();
      const db: Db = { query: on(client), tx: (inner) => inner(db) };
      let broken = false;
      try {
        await client.query("begin");
        const result = await run(db);
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback").catch(() => (broken = true));
        throw error;
      } finally {
        client.release(broken);
      }
    },
  };
}
