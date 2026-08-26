import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createGoogleAuth } from "./google-auth.js";
import { ValuationSheetService } from "./application/valuation-sheet-service.js";
import { GoogleSheetsGateway } from "./infrastructure/google/google-sheets-gateway.js";

const config = loadConfig();
const gateway = new GoogleSheetsGateway(createGoogleAuth(config));
const sheetService = new ValuationSheetService(gateway);
const app = createApp(config, sheetService);

serve({ fetch: app.fetch, port: config.port }, () => {
  console.log(`cap-valoraciones-api listening on port ${config.port}`);
});
