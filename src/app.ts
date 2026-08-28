import { Hono } from "hono";
import type { AppConfig } from "./config.js";
import { parsePrepareSheetRequest, parseSheetOptions, parseWriteResultRequest } from "./contracts.js";
import { TokenAuthorizer } from "./auth/token-auth.js";
import type { ValuationSheetService } from "./application/valuation-sheet-service.js";
import type { Logger } from "./observability/logger.js";

const MAX_BODY_BYTES = 128 * 1024;
type AppEnvironment = { Variables: { requestId: string } };

const errorMessage = (error: unknown): string => error instanceof Error ? error.message : "Unexpected error";

export const createApp = (
  config: AppConfig,
  sheets: ValuationSheetService,
  logger: Logger,
): Hono<AppEnvironment> => {
  const app = new Hono<AppEnvironment>();
  const authorizer = new TokenAuthorizer(config.apiTokenHashes);

  app.use("*", async (context, next) => {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    context.set("requestId", requestId);
    logger.info("http.request.started", {
      requestId,
      method: context.req.method,
      path: context.req.path,
      origin: context.req.header("Origin") || null,
      contentLength: context.req.header("Content-Length") || null,
    });
    const origin = context.req.header("Origin");
    if (origin && config.allowedOrigins.includes(origin)) {
      context.header("Access-Control-Allow-Origin", origin);
      context.header("Vary", "Origin");
    }
    context.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
    context.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    if (context.req.method === "OPTIONS") {
      logger.info("http.request.completed", { requestId, status: 204, durationMs: Date.now() - startedAt });
      return context.body(null, 204);
    }
    await next();
    logger.info("http.request.completed", {
      requestId,
      status: context.res.status,
      durationMs: Date.now() - startedAt,
    });
  });

  app.get("/health", (context) => context.json({ status: "ok" }));

  app.use("/v1/*", async (context, next) => {
    if (!authorizer.isAuthorized(context.req.header("Authorization"))) {
      logger.warn("auth.rejected", { requestId: context.get("requestId"), path: context.req.path });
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
      if (config.logRequestBodies) logger.debug("sheets.verify.body", { requestId: context.get("requestId"), body });
      if (typeof body !== "object" || body === null) throw new Error("body must be an object");
      const record = body as Record<string, unknown>;
      if (typeof record.sheetId !== "string" || !record.sheetId.trim()) throw new Error("sheetId is required");
      const options = parseSheetOptions(record.options);
      const metadata = await sheets.verify(record.sheetId.trim(), options.tabName);
      logger.info("sheets.verify.succeeded", { requestId: context.get("requestId"), sheetId: record.sheetId, tabName: options.tabName, metadata });
      return context.json({ ok: true, sheet: metadata });
    } catch (error) {
      logger.error("sheets.verify.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      return context.json({ error: { code: "SHEET_VERIFY_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.post("/v1/sheets/prepare", async (context) => {
    try {
      const body = await context.req.json<unknown>();
      if (config.logRequestBodies) logger.debug("sheets.prepare.body", { requestId: context.get("requestId"), body });
      const request = parsePrepareSheetRequest(body);
      logger.debug("sheets.prepare.parsed", { requestId: context.get("requestId"), request });
      const result = await sheets.prepare(request);
      logger.info("sheets.prepare.succeeded", { requestId: context.get("requestId"), sheetId: request.sheetId, totalRows: result.rows.length, locale: result.locale });
      return context.json({ ok: true, rows: result.rows, totalRows: result.rows.length, locale: result.locale });
    } catch (error) {
      logger.error("sheets.prepare.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      return context.json({ error: { code: "SHEET_PREPARE_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.post("/v1/results", async (context) => {
    try {
      const body = await context.req.json<unknown>();
      if (config.logRequestBodies) logger.debug("results.write.body", { requestId: context.get("requestId"), body });
      const request = parseWriteResultRequest(body);
      logger.info("results.write.parsed", { requestId: context.get("requestId"), provider: request.provider, rowIndex: request.rowIndex, status: request.result.status, sheetId: request.sheetId });
      await sheets.writeResult(request);
      logger.info("results.write.succeeded", { requestId: context.get("requestId"), provider: request.provider, rowIndex: request.rowIndex, status: request.result.status });
      return context.json({ ok: true, provider: request.provider, rowIndex: request.rowIndex });
    } catch (error) {
      logger.error("results.write.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      return context.json({ error: { code: "RESULT_WRITE_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.notFound((context) => context.json({ error: { code: "NOT_FOUND", message: "Route not found" } }, 404));
  return app;
};
