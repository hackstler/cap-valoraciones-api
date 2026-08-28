import "dotenv/config";
import { loadConfig } from "../config.js";
import { createDatabasePool } from "../infrastructure/database/postgres.js";
import { migrateDatabase } from "../infrastructure/database/migrations.js";

const config = loadConfig();
const db = createDatabasePool(config.databaseUrl);
try {
  await migrateDatabase(db);
  console.log("Database migrations completed");
} finally {
  await db.end();
}
