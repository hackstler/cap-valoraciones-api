import "dotenv/config";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createGoogleAuth } from "./google-auth.js";
import { ValuationSheetService } from "./application/valuation-sheet-service.js";
import { GoogleSheetsGateway } from "./infrastructure/google/google-sheets-gateway.js";
import { JsonLogger } from "./observability/logger.js";

const config = loadConfig();
const logger = new JsonLogger(config.logLevel);
const gateway = new GoogleSheetsGateway(createGoogleAuth(config));
const sheetService = new ValuationSheetService(gateway);
const app = createApp(config, sheetService, logger);

serve({ fetch: app.fetch, port: config.port }, () => {
  logger.info("server.started", {
    port: config.port,
    googleAuthMode: config.googleAuthMode,
    allowedOrigins: config.allowedOrigins,
    requestBodyLogging: config.logRequestBodies,
  });
});
