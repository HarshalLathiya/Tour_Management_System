import pg from "pg";
import type { PoolClient } from "pg";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.resolve(__dirname, "../../.env.local"), quiet: true });
dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });

// A DATE has no time zone, so keep it as "YYYY-MM-DD" instead of shifting it through local time.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);
// TIMESTAMP columns always hold UTC.
pg.types.setTypeParser(
  pg.types.builtins.TIMESTAMP,
  (value) => new Date(`${value.replace(" ", "T")}Z`)
);
pg.defaults.parseInputDatesAsUTC = true;

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || "localhost",
  user: process.env.POSTGRES_USER || "postgres",
  password: process.env.POSTGRES_PASSWORD || "",
  database: process.env.POSTGRES_DB || "tour_management_system",
  port: Number(process.env.POSTGRES_PORT) || 5432,
  options: "-c timezone=UTC",
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Without a listener, a dropped idle connection would crash the process.
pool.on("error", (error) => console.error("Idle database client error:", error.message));

/** Anything that can run a query: the pool or a client inside a transaction. */
export type Db = Pick<PoolClient, "query">;

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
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

export default pool;
