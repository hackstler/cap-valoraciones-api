import { Hono, type Context } from "hono";
import type { AppConfig } from "./config.js";
import { parsePrepareSheetRequest, parseSheetOptions, parseWriteResultRequest } from "./contracts.js";
import { LicenseAuthError, type LicenseAuthenticator } from "./application/license-authenticator.js";
import { GoogleAuthorizationRequiredError, type UserSheetsExecutor } from "./application/user-sheets-executor.js";
import type { GoogleOAuthService } from "./application/google-oauth-service.js";
import { AdminAuthenticationError, type AdminKeyAuthenticator } from "./application/admin-key-authenticator.js";
import { AdminServiceError, type AdminUserService } from "./application/admin-user-service.js";
import {
  parseCreateIdentityRequest,
  parseEmail,
  parseLicenseStatusRequest,
  parseUserProfileRequest,
  parseUserStatusRequest,
} from "./admin-contracts.js";
import type { AuthenticatedUser } from "./domain/identity.js";
import type { Logger } from "./observability/logger.js";

const MAX_BODY_BYTES = 128 * 1024;
type AppEnvironment = { Variables: { requestId: string; principal: AuthenticatedUser } };
export interface AppDependencies {
  adminAuthenticator: AdminKeyAuthenticator;
  adminUsers: AdminUserService;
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

const readJsonBody = async (context: AppContext, config: AppConfig, logger: Logger): Promise<unknown> => {
  const body = await context.req.json<unknown>();
  if (config.logRequestBodies) {
    logger.debug("http.request.body", { requestId: context.get("requestId"), path: context.req.path, body });
  }
  return body;
};

const adminErrorStatus = (error: AdminServiceError): 404 | 409 =>
  error.code === "USER_ALREADY_EXISTS" ? 409 : 404;

export const createApp = (config: AppConfig, dependencies: AppDependencies, logger: Logger): Hono<AppEnvironment> => {
  const app = new Hono<AppEnvironment>();

  app.use("*", async (context, next) => {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    context.set("requestId", requestId);
    context.header("X-Request-Id", requestId);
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
    context.header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Admin-Key");
    context.header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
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

  app.use("/v1/admin/*", async (context, next) => {
    try {
      dependencies.adminAuthenticator.authenticate(context.req.header("X-Admin-Key"));
    } catch (error) {
      const message = error instanceof AdminAuthenticationError ? error.message : "Invalid administration key";
      logger.warn("admin.auth.rejected", { requestId: context.get("requestId"), path: context.req.path });
      return context.json({ error: { code: "ADMIN_UNAUTHORIZED", message } }, 401);
    }
    const length = Number(context.req.header("Content-Length") || 0);
    if (length > MAX_BODY_BYTES) return context.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" } }, 413);
    await next();
    return undefined;
  });

  app.use("/v1/*", async (context, next) => {
    if (context.req.path.startsWith("/v1/admin/")) {
      await next();
      return undefined;
    }
    try {
      const principal = await dependencies.authenticator.authenticate(context.req.header("Authorization"));
      context.set("principal", principal);
      logger.info("auth.accepted", {
        requestId: context.get("requestId"),
        path: context.req.path,
        userId: principal.userId,
        licenseId: principal.licenseId,
      });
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

  app.post("/v1/admin/users", async (context) => {
    try {
      const request = parseCreateIdentityRequest(await readJsonBody(context, config, logger));
      const created = await dependencies.adminUsers.createUser(request.email, request.expiresAt, request.displayName);
      logger.info("admin.user.created", { requestId: context.get("requestId"), targetUserId: created.user.id, targetEmail: created.user.email });
      return context.json({ ok: true, ...created }, 201);
    } catch (error) {
      logger.error("admin.user.create.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      if (error instanceof AdminServiceError) {
        return context.json({ error: { code: error.code, message: error.message } }, adminErrorStatus(error));
      }
      return context.json({ error: { code: "ADMIN_BAD_REQUEST", message: errorMessage(error) } }, 400);
    }
  });

  app.get("/v1/admin/users", async (context) => {
    try {
      const emailQuery = context.req.query("email");
      if (emailQuery !== undefined) {
        const email = parseEmail(emailQuery);
        const user = await dependencies.adminUsers.getUser(email);
        logger.info("admin.user.read", { requestId: context.get("requestId"), targetUserId: user.id, targetEmail: user.email });
        return context.json({ ok: true, user });
      }

      const users = await dependencies.adminUsers.listUsers();
      logger.info("admin.users.listed", { requestId: context.get("requestId"), userCount: users.length });
      return context.json({ ok: true, users, count: users.length });
    } catch (error) {
      if (error instanceof AdminServiceError) {
        return context.json({ error: { code: error.code, message: error.message } }, adminErrorStatus(error));
      }
      return context.json({ error: { code: "ADMIN_BAD_REQUEST", message: errorMessage(error) } }, 400);
    }
  });

  app.post("/v1/admin/licenses", async (context) => {
    try {
      const request = parseCreateIdentityRequest(await readJsonBody(context, config, logger));
      const created = await dependencies.adminUsers.createLicense(request.email, request.expiresAt);
      logger.info("admin.license.created", { requestId: context.get("requestId"), targetUserId: created.user.id, targetEmail: created.user.email });
      return context.json({ ok: true, ...created }, 201);
    } catch (error) {
      logger.error("admin.license.create.failed", { requestId: context.get("requestId"), error: errorMessage(error) });
      if (error instanceof AdminServiceError) {
        return context.json({ error: { code: error.code, message: error.message } }, adminErrorStatus(error));
      }
      return context.json({ error: { code: "ADMIN_BAD_REQUEST", message: errorMessage(error) } }, 400);
    }
  });

  app.patch("/v1/admin/users/status", async (context) => {
    try {
      const request = parseUserStatusRequest(await readJsonBody(context, config, logger));
      const user = await dependencies.adminUsers.updateUserStatus(request.email, request.status);
      logger.warn("admin.user.status.changed", { requestId: context.get("requestId"), targetUserId: user.id, targetEmail: user.email, status: user.status });
      return context.json({ ok: true, user });
    } catch (error) {
      if (error instanceof AdminServiceError) {
        return context.json({ error: { code: error.code, message: error.message } }, adminErrorStatus(error));
      }
      return context.json({ error: { code: "ADMIN_BAD_REQUEST", message: errorMessage(error) } }, 400);
    }
  });

  app.patch("/v1/admin/users/profile", async (context) => {
    try {
      const request = parseUserProfileRequest(await readJsonBody(context, config, logger));
      const user = await dependencies.adminUsers.updateDisplayName(request.email, request.displayName);
      logger.info("admin.user.profile.changed", {
        requestId: context.get("requestId"),
        targetUserId: user.id,
        targetEmail: user.email,
      });
      return context.json({ ok: true, user });
    } catch (error) {
      if (error instanceof AdminServiceError) {
        return context.json({ error: { code: error.code, message: error.message } }, adminErrorStatus(error));
      }
      return context.json({ error: { code: "ADMIN_BAD_REQUEST", message: errorMessage(error) } }, 400);
    }
  });

  app.patch("/v1/admin/licenses/status", async (context) => {
    try {
      const request = parseLicenseStatusRequest(await readJsonBody(context, config, logger));
      const user = await dependencies.adminUsers.updateLicenseStatus(
        request.email, request.tokenHash, request.status, request.expiry,
      );
      logger.warn("admin.license.status.changed", { requestId: context.get("requestId"), targetUserId: user.id, targetEmail: user.email, status: request.status });
      return context.json({ ok: true, user });
    } catch (error) {
      if (error instanceof AdminServiceError) {
        return context.json({ error: { code: error.code, message: error.message } }, adminErrorStatus(error));
      }
      return context.json({ error: { code: "ADMIN_BAD_REQUEST", message: errorMessage(error) } }, 400);
    }
  });

  app.delete("/v1/admin/google-connection", async (context) => {
    try {
      const email = parseEmail(context.req.query("email"));
      await dependencies.adminUsers.disconnectGoogle(email);
      logger.warn("admin.google.disconnected", { requestId: context.get("requestId"), targetEmail: email });
      return context.json({ ok: true });
    } catch (error) {
      if (error instanceof AdminServiceError) {
        return context.json({ error: { code: error.code, message: error.message } }, adminErrorStatus(error));
      }
      return context.json({ error: { code: "ADMIN_BAD_REQUEST", message: errorMessage(error) } }, 400);
    }
  });

  app.post("/v1/auth/verify", async (context) => {
    const principal = context.get("principal");
    const google = await dependencies.oauth.status(principal.userId);
    return context.json({
      ok: true,
      user: { email: principal.email, displayName: principal.displayName },
      google,
    });
  });
  app.post("/v1/google/oauth/start", async (context) => context.json({ ok: true, ...await dependencies.oauth.start(context.get("principal").userId) }));
  app.post("/v1/google/oauth/status", async (context) => context.json({ ok: true, google: await dependencies.oauth.status(context.get("principal").userId) }));
  app.delete("/v1/google/oauth/connection", async (context) => {
    await dependencies.oauth.disconnect(context.get("principal").userId);
    return context.json({ ok: true });
  });

  app.post("/v1/sheets/verify", async (context) => {
    try {
      const body = await readJsonBody(context, config, logger);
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
      const request = parsePrepareSheetRequest(await readJsonBody(context, config, logger));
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
      // TODO(data-integrity): Include refCatastral in WriteResultRequest and re-read the
      // configured cadastral-reference cell immediately before writing. If the value at
      // rowIndex no longer matches (for example after sorting/inserting rows), return
      // HTTP 409 ROW_REFERENCE_MISMATCH and do not modify the spreadsheet.
      const request = parseWriteResultRequest(await readJsonBody(context, config, logger));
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
