export interface AppConfig {
  port: number;
  databaseUrl: string;
  allowedOrigins: string[];
  googleClientId: string;
  googleClientSecret: string;
  googleOAuthRedirectUri: string;
  googleOAuthSuccessRedirect: string;
  tokenEncryptionKey: string;
  adminApiKeyHash: string;
  logLevel: "debug" | "info" | "warn" | "error";
  logRequestBodies: boolean;
}

const required = (name: string, value: string | undefined): string => {
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  const config: AppConfig = {
    port: Number.parseInt(env.PORT || "3000", 10),
    databaseUrl: required("DATABASE_URL", env.DATABASE_URL),
    allowedOrigins: (env.ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean),
    googleClientId: required("GOOGLE_CLIENT_ID", env.GOOGLE_CLIENT_ID),
    googleClientSecret: required("GOOGLE_CLIENT_SECRET", env.GOOGLE_CLIENT_SECRET),
    googleOAuthRedirectUri: required("GOOGLE_OAUTH_REDIRECT_URI", env.GOOGLE_OAUTH_REDIRECT_URI),
    googleOAuthSuccessRedirect: required("GOOGLE_OAUTH_SUCCESS_REDIRECT", env.GOOGLE_OAUTH_SUCCESS_REDIRECT),
    tokenEncryptionKey: required("TOKEN_ENCRYPTION_KEY", env.TOKEN_ENCRYPTION_KEY),
    adminApiKeyHash: required("ADMIN_API_KEY_HASH", env.ADMIN_API_KEY_HASH).toLowerCase(),
    logLevel: (["debug", "info", "warn", "error"].includes(env.LOG_LEVEL || "info")
      ? env.LOG_LEVEL || "info" : "info") as AppConfig["logLevel"],
    logRequestBodies: env.LOG_REQUEST_BODIES === "true",
  };
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error("PORT must be a valid TCP port");
  }
  if (!/^https:\/\//.test(config.googleOAuthRedirectUri)) throw new Error("GOOGLE_OAUTH_REDIRECT_URI must use HTTPS");
  if (!/^https:\/\//.test(config.googleOAuthSuccessRedirect)) throw new Error("GOOGLE_OAUTH_SUCCESS_REDIRECT must use HTTPS");
  if (!/^[a-f0-9]{64}$/.test(config.adminApiKeyHash)) throw new Error("ADMIN_API_KEY_HASH must be a SHA-256 hex digest");
  return config;
};
