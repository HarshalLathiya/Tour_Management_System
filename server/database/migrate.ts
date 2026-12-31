import pool from "./db";
import { migrateDown, migrateUp } from "./migrator";

/** Usage: `tsx server/database/migrate.ts` to migrate up, `tsx server/database/migrate.ts down` to undo one step. */
async function main() {
  try {
    if (process.argv[2] === "down") {
      const reverted = await migrateDown(pool);
      console.warn(reverted ? `Rolled back ${reverted}` : "Nothing to roll back");
    } else {
      const applied = await migrateUp(pool);
      console.warn(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date");
    }
  } catch (error) {
    console.error("Migration failed:", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
