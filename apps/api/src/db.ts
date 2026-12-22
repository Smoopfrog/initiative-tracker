import pg from "pg";

export type Pool = pg.Pool;
/** Anything that can run a query: the pool, or one connection inside a transaction. */
export type Queryable = Pick<pg.ClientBase, "query">;

/** A pool reuses a few open connections, because opening one per request is slow. */
export function createPool(connectionString: string): Pool {
  const pool = new pg.Pool({ connectionString });

  // Without this, losing an idle connection (a database restart) would crash the process.
  pool.on("error", (error) => console.error("Idle database connection failed", error));

  return pool;
}

/** Runs `work` in a transaction: everything it does is kept, or if it throws, none of it is. */
export async function withTransaction<Result>(
  pool: Pool,
  work: (client: pg.PoolClient) => Promise<Result>
): Promise<Result> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
