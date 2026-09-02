import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import { loadConfig } from "../config.js";
import { createDatabasePool } from "../infrastructure/database/postgres.js";
import { migrateDatabase } from "../infrastructure/database/migrations.js";

const argument = (name: string): string | undefined => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const email = argument("email")?.trim().toLowerCase();
const displayName = argument("display-name")?.trim() || null;
if (!email) {
  throw new Error("Usage: npm run user:create -- --email user@example.com [--token existing-token | --token-hash-env ENV_NAME]");
}
const tokenHashEnvironmentName = argument("token-hash-env");
const suppliedHash = (
  tokenHashEnvironmentName
    ? process.env[tokenHashEnvironmentName]?.split(",")[0]
    : argument("token-hash")
)?.trim().toLowerCase();
if (suppliedHash && !/^[a-f0-9]{64}$/.test(suppliedHash)) throw new Error("--token-hash must be a SHA-256 hex digest");
type LicenseCredential =
  | { kind: "existing-hash"; tokenHash: string }
  | { kind: "new-token"; token: string; tokenHash: string };
const credential: LicenseCredential = suppliedHash
  ? { kind: "existing-hash", tokenHash: suppliedHash }
  : (() => {
      const token = argument("token") || `cap_${randomBytes(32).toString("base64url")}`;
      return { kind: "new-token", token, tokenHash: createHash("sha256").update(token).digest("hex") };
    })();

const config = loadConfig();
const db = createDatabasePool(config.databaseUrl);
try {
  await migrateDatabase(db);
  const user = await db.query<{ id: string }>(`
    INSERT INTO users (email, display_name) VALUES ($1, $2)
    ON CONFLICT (email) DO UPDATE SET
      display_name = COALESCE(EXCLUDED.display_name, users.display_name),
      updated_at = NOW()
    RETURNING id
  `, [email, displayName]);
  const createdUser = user.rows[0];
  if (!createdUser) throw new Error("User creation did not return an id");
  await db.query(`
    INSERT INTO licenses (user_id, token_hash) VALUES ($1, $2)
    ON CONFLICT (token_hash) DO UPDATE SET user_id = EXCLUDED.user_id, status = 'ACTIVE', updated_at = NOW()
  `, [createdUser.id, credential.tokenHash]);
  console.log(JSON.stringify(credential.kind === "new-token"
    ? { email, licenseToken: credential.token }
    : { email, migratedTokenHash: true }, null, 2));
} finally {
  await db.end();
}
