import { Hono } from "hono";
import type { AppConfig } from "./config.js";
import { parsePrepareSheetRequest, parseSheetOptions, parseWriteResultRequest } from "./contracts.js";
import { TokenAuthorizer } from "./auth/token-auth.js";
import type { ValuationSheetService } from "./application/valuation-sheet-service.js";

const MAX_BODY_BYTES = 128 * 1024;

const errorMessage = (error: unknown): string => error instanceof Error ? error.message : "Unexpected error";

export const createApp = (config: AppConfig, sheets: ValuationSheetService): Hono => {
  const app = new Hono();
  const authorizer = new TokenAuthorizer(config.apiTokenHashes);

  app.use("*", async (context, next) => {
    const origin = context.req.header("Origin");
    if (origin && config.allowedOrigins.includes(origin)) {
      context.header("Access-Control-Allow-Origin", origin);
      context.header("Vary", "Origin");
    }
    context.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
    context.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    if (context.req.method === "OPTIONS") return context.body(null, 204);
    await next();
  });

  app.get("/health", (context) => context.json({ status: "ok" }));

  app.use("/v1/*", async (context, next) => {
    if (!authorizer.isAuthorized(context.req.header("Authorization"))) {
      return context.json({ error: { code: "UNAUTHORIZED", message: "Invalid API token" } }, 401);
    }
    const length = Number(context.req.header("Content-Length") || 0);
    if (length > MAX_BODY_BYTES) {
      return context.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" } }, 413);
    }
    await next();
  });

  app.post("/v1/auth/verify", (context) => context.json({ ok: true }));

  app.post("/v1/sheets/verify", async (context) => {
    try {
      const body = await context.req.json<unknown>();
      if (typeof body !== "object" || body === null) throw new Error("body must be an object");
      const record = body as Record<string, unknown>;
      if (typeof record.sheetId !== "string" || !record.sheetId.trim()) throw new Error("sheetId is required");
      const options = parseSheetOptions(record.options);
      const metadata = await sheets.verify(record.sheetId.trim(), options.tabName);
      return context.json({ ok: true, sheet: metadata });
    } catch (error) {
      return context.json({ error: { code: "SHEET_VERIFY_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.post("/v1/sheets/prepare", async (context) => {
    try {
      const request = parsePrepareSheetRequest(await context.req.json<unknown>());
      const result = await sheets.prepare(request);
      return context.json({ ok: true, rows: result.rows, totalRows: result.rows.length, locale: result.locale });
    } catch (error) {
      return context.json({ error: { code: "SHEET_PREPARE_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.post("/v1/results", async (context) => {
    try {
      const request = parseWriteResultRequest(await context.req.json<unknown>());
      await sheets.writeResult(request);
      return context.json({ ok: true, provider: request.provider, rowIndex: request.rowIndex });
    } catch (error) {
      return context.json({ error: { code: "RESULT_WRITE_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.notFound((context) => context.json({ error: { code: "NOT_FOUND", message: "Route not found" } }, 404));
  return app;
};
