import pg from "pg";

/** Creates the database in the connection URL if it doesn't exist. For development and tests. */
export async function createDatabaseIfMissing(databaseUrl: string): Promise<boolean> {
  const url = new URL(databaseUrl);
  const name = decodeURIComponent(url.pathname.slice(1));
  // You can't create a database while connected to it, so connect to the default one.
  url.pathname = "/postgres";

  const client = new pg.Client({ connectionString: url.href });
  await client.connect();

  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);

    if (rowCount) {
      return false;
    }

    // Names can't be passed as $1 parameters, so escape it instead.
    await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    return true;
  } finally {
    await client.end();
  }
}
