import path from "path";
import dotenv from "dotenv";
import pg from "pg";
import { migrateUp } from "../server/database/migrator";

/** Rebuild an empty test database before the run. */
export default async function setup() {
  dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });
  const database = process.env.TEST_POSTGRES_DB || "tour_management_test";
  if (!/^[a-z0-9_]*test[a-z0-9_]*$/.test(database)) {
    throw new Error(`Refusing to reset "${database}": a test database name must contain "test"`);
  }
  const connection = {
    host: process.env.POSTGRES_HOST || "localhost",
    port: Number(process.env.POSTGRES_PORT) || 5432,
    user: process.env.POSTGRES_USER || "postgres",
    password: process.env.POSTGRES_PASSWORD || "",
  };

  const admin = new pg.Client({ ...connection, database: "postgres" });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${database}`);
  await admin.end();

  const pool = new pg.Pool({ ...connection, database });
  await migrateUp(pool);
  await pool.end();
}
