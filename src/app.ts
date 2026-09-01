import { Hono, type Context } from "hono";
import type { AppConfig } from "./config.js";
import { parsePrepareSheetRequest, parseSheetOptions, parseWriteResultRequest } from "./contracts.js";
import { LicenseAuthError, type LicenseAuthenticator } from "./application/license-authenticator.js";
import { GoogleAuthorizationRequiredError, type UserSheetsExecutor } from "./application/user-sheets-executor.js";
import type { GoogleOAuthService } from "./application/google-oauth-service.js";
import type { AuthenticatedUser } from "./domain/identity.js";
import type { Logger } from "./observability/logger.js";

const MAX_BODY_BYTES = 128 * 1024;
type AppEnvironment = { Variables: { requestId: string; principal: AuthenticatedUser } };
export interface AppDependencies {
  authenticator: LicenseAuthenticator;
  oauth: GoogleOAuthService;
  sheets: UserSheetsExecutor;
}

const errorMessage = (error: unknown): string => error instanceof Error ? error.message : "Unexpected error";
type AppContext = Context<AppEnvironment>;
type GoogleRequiredResponse = Response | null;

const googleRequired = (context: AppContext, error: unknown): GoogleRequiredResponse => {
  if (!(error instanceof GoogleAuthorizationRequiredError)) return null;
  return context.json({ error: { code: "GOOGLE_AUTH_REQUIRED", message: error.message } }, 428);
};

export const createApp = (config: AppConfig, dependencies: AppDependencies, logger: Logger): Hono<AppEnvironment> => {
  const app = new Hono<AppEnvironment>();

  app.use("*", async (context, next) => {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    context.set("requestId", requestId);
    logger.info("http.request.started", {
      requestId, method: context.req.method, path: context.req.path,
      origin: context.req.header("Origin") || null,
      contentLength: context.req.header("Content-Length") || null,
    });
    const origin = context.req.header("Origin");
    if (origin && config.allowedOrigins.includes(origin)) {
      context.header("Access-Control-Allow-Origin", origin);
      context.header("Vary", "Origin");
    }
    context.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
    context.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    if (context.req.method === "OPTIONS") return context.body(null, 204);
    try {
      await next();
    } finally {
      logger.info("http.request.completed", { requestId, status: context.res.status, durationMs: Date.now() - startedAt });
    }
    return undefined;
  });

  app.get("/health", (context) => context.json({ status: "ok" }));

  app.get("/v1/google/oauth/callback", async (context) => {
    try {
      const result = await dependencies.oauth.complete(context.req.query("code") || "", context.req.query("state") || "");
      logger.info("oauth.completed", { requestId: context.get("requestId"), userId: result.userId, googleEmail: result.googleEmail });
      const redirect = new URL(config.googleOAuthSuccessRedirect);
      redirect.searchParams.set("connected", "1");
      return context.redirect(redirect.toString(), 302);
    } catch (error) {
      logger.error("oauth.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      return context.json({ error: { code: "OAUTH_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.use("/v1/*", async (context, next) => {
    try {
      context.set("principal", await dependencies.authenticator.authenticate(context.req.header("Authorization")));
    } catch (error) {
      const authError = error instanceof LicenseAuthError ? error : new LicenseAuthError("INVALID_LICENSE", "Invalid license");
      const status = authError.code === "INVALID_LICENSE" ? 401 : 403;
      logger.warn("auth.rejected", { requestId: context.get("requestId"), path: context.req.path, code: authError.code });
      return context.json({ error: { code: authError.code, message: authError.message } }, status);
    }
    const length = Number(context.req.header("Content-Length") || 0);
    if (length > MAX_BODY_BYTES) return context.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" } }, 413);
    await next();
    return undefined;
  });

  app.post("/v1/auth/verify", async (context) => {
    const principal = context.get("principal");
    const google = await dependencies.oauth.status(principal.userId);
    return context.json({ ok: true, user: { email: principal.email }, google });
  });
  app.post("/v1/google/oauth/start", async (context) => context.json({ ok: true, ...await dependencies.oauth.start(context.get("principal").userId) }));
  app.post("/v1/google/oauth/status", async (context) => context.json({ ok: true, google: await dependencies.oauth.status(context.get("principal").userId) }));
  app.delete("/v1/google/oauth/connection", async (context) => {
    await dependencies.oauth.disconnect(context.get("principal").userId);
    return context.json({ ok: true });
  });

  app.post("/v1/sheets/verify", async (context) => {
    try {
      const body = await context.req.json<unknown>();
      if (typeof body !== "object" || body === null) throw new Error("body must be an object");
      const record = body as Record<string, unknown>;
      if (typeof record.sheetId !== "string" || !record.sheetId.trim()) throw new Error("sheetId is required");
      const sheetId = record.sheetId.trim();
      const options = parseSheetOptions(record.options);
      const metadata = await dependencies.sheets.execute(context.get("principal").userId, (sheets) => sheets.verify(sheetId, options.tabName));
      return context.json({ ok: true, sheet: metadata });
    } catch (error) {
      const authResponse = googleRequired(context, error); if (authResponse) return authResponse;
      logger.error("sheets.verify.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      return context.json({ error: { code: "SHEET_VERIFY_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.post("/v1/sheets/prepare", async (context) => {
    try {
      const request = parsePrepareSheetRequest(await context.req.json<unknown>());
      const result = await dependencies.sheets.execute(context.get("principal").userId, (sheets) => sheets.prepare(request));
      logger.info("sheets.prepare.succeeded", { requestId: context.get("requestId"), userId: context.get("principal").userId, sheetId: request.sheetId, totalRows: result.rows.length });
      return context.json({ ok: true, rows: result.rows, totalRows: result.rows.length, locale: result.locale });
    } catch (error) {
      const authResponse = googleRequired(context, error); if (authResponse) return authResponse;
      logger.error("sheets.prepare.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      return context.json({ error: { code: "SHEET_PREPARE_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.post("/v1/results", async (context) => {
    try {
      const request = parseWriteResultRequest(await context.req.json<unknown>());
      await dependencies.sheets.execute(context.get("principal").userId, (sheets) => sheets.writeResult(request));
      logger.info("results.write.succeeded", { requestId: context.get("requestId"), userId: context.get("principal").userId, provider: request.provider, rowIndex: request.rowIndex, status: request.result.status });
      return context.json({ ok: true, provider: request.provider, rowIndex: request.rowIndex });
    } catch (error) {
      const authResponse = googleRequired(context, error); if (authResponse) return authResponse;
      logger.error("results.write.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      return context.json({ error: { code: "RESULT_WRITE_FAILED", message: errorMessage(error) } }, 400);
    }
  });

  app.notFound((context) => context.json({ error: { code: "NOT_FOUND", message: "Route not found" } }, 404));
  return app;
};
