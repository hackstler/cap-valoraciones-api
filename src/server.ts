import "dotenv/config";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { JsonLogger } from "./observability/logger.js";
import { createDatabasePool } from "./infrastructure/database/postgres.js";
import {
  PostgresGoogleConnectionRepository,
  PostgresAdminIdentityRepository,
  PostgresLicenseRepository,
  PostgresOAuthStateRepository,
} from "./infrastructure/database/postgres-identity-repositories.js";
import { LicenseAuthenticator } from "./application/license-authenticator.js";
import { AesGcmTokenCipher } from "./infrastructure/security/aes-token-cipher.js";
import { GoogleWebOAuthGateway } from "./infrastructure/google/google-oauth-gateway.js";
import { GoogleOAuthService } from "./application/google-oauth-service.js";
import { GoogleSheetsGatewayFactory } from "./infrastructure/google/google-sheets-gateway-factory.js";
import { UserSheetsExecutor } from "./application/user-sheets-executor.js";
import { AdminKeyAuthenticator } from "./application/admin-key-authenticator.js";
import { AdminUserService } from "./application/admin-user-service.js";

const config = loadConfig();
const logger = new JsonLogger(config.logLevel);
const db = createDatabasePool(config.databaseUrl);
const licenses = new PostgresLicenseRepository(db);
const connections = new PostgresGoogleConnectionRepository(db);
const states = new PostgresOAuthStateRepository(db);
const adminIdentities = new PostgresAdminIdentityRepository(db);
const cipher = new AesGcmTokenCipher(config.tokenEncryptionKey);
const oauthGateway = new GoogleWebOAuthGateway(
  config.googleClientId,
  config.googleClientSecret,
  config.googleOAuthRedirectUri,
);
const oauth = new GoogleOAuthService(oauthGateway, states, connections, cipher);
const sheets = new UserSheetsExecutor(
  connections,
  cipher,
  new GoogleSheetsGatewayFactory(config.googleClientId, config.googleClientSecret),
);
const app = createApp(config, {
  adminAuthenticator: new AdminKeyAuthenticator(config.adminApiKeyHash),
  adminUsers: new AdminUserService(adminIdentities),
  authenticator: new LicenseAuthenticator(licenses),
  oauth,
  sheets,
}, logger);

serve({ fetch: app.fetch, port: config.port }, () => {
  logger.info("server.started", {
    port: config.port,
    allowedOrigins: config.allowedOrigins,
    requestBodyLogging: config.logRequestBodies,
  });
});

const shutdown = async (): Promise<void> => {
  await db.end();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
