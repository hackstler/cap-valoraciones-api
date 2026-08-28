import pg from "pg";

export type DatabasePool = pg.Pool;

export const createDatabasePool = (databaseUrl: string): DatabasePool => new pg.Pool({
  connectionString: databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
});
