import type { Pool } from "pg";
import { schema } from "../schema";
import { migrations } from "../migrations";

const TRACKING_TABLE = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(255) PRIMARY KEY,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`;

async function runStep(pool: Pool, sql: string, record: string, name: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query(record, [name]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Create the baseline schema and apply every pending migration. Safe to run repeatedly. */
export async function migrateUp(pool: Pool): Promise<string[]> {
  const existing = await pool.query("SELECT to_regclass('public.users') AS users");
  if (!existing.rows[0].users) await pool.query(schema);
  await pool.query(TRACKING_TABLE);

  const { rows } = await pool.query<{ name: string }>("SELECT name FROM schema_migrations");
  const applied = new Set(rows.map((row) => row.name));
  const pending = migrations.filter((migration) => !applied.has(migration.name));

  for (const { name, up } of pending) {
    await runStep(pool, up, "INSERT INTO schema_migrations (name) VALUES ($1)", name);
  }
  return pending.map((migration) => migration.name);
}

/** Roll back the most recently applied migration. */
export async function migrateDown(pool: Pool): Promise<string | null> {
  await pool.query(TRACKING_TABLE);
  const { rows } = await pool.query<{ name: string }>(
    "SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1"
  );
  const migration = migrations.find((candidate) => candidate.name === rows[0]?.name);
  if (!migration) return null;

  await runStep(
    pool,
    migration.down,
    "DELETE FROM schema_migrations WHERE name = $1",
    migration.name
  );
  return migration.name;
}
