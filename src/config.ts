export type GoogleAuthMode =
  | "application-default"
  | "service-account-json"
  | "oauth-refresh-token";

export interface AppConfig {
  port: number;
  apiTokenHashes: string[];
  allowedOrigins: string[];
  googleAuthMode: GoogleAuthMode;
  googleServiceAccountJsonB64?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  googleRefreshToken?: string;
  logLevel: "debug" | "info" | "warn" | "error";
  logRequestBodies: boolean;
}

const required = (name: string, value: string | undefined): string => {
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  const googleAuthMode = (env.GOOGLE_AUTH_MODE || "application-default") as GoogleAuthMode;
  if (!["application-default", "service-account-json", "oauth-refresh-token"].includes(googleAuthMode)) {
    throw new Error(`Unsupported GOOGLE_AUTH_MODE: ${googleAuthMode}`);
  }

  const config: AppConfig = {
    port: Number.parseInt(env.PORT || "3000", 10),
    apiTokenHashes: (env.CAP_API_TOKEN_HASHES || "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
    allowedOrigins: (env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
    googleAuthMode,
    logLevel: (["debug", "info", "warn", "error"].includes(env.LOG_LEVEL || "info")
      ? env.LOG_LEVEL || "info"
      : "info") as AppConfig["logLevel"],
    logRequestBodies: env.LOG_REQUEST_BODIES === "true",
  };

  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error("PORT must be a valid TCP port");
  }
  if (config.apiTokenHashes.length === 0) {
    throw new Error("CAP_API_TOKEN_HASHES must contain at least one token hash");
  }
  if (config.apiTokenHashes.some((hash) => !/^[a-f0-9]{64}$/.test(hash))) {
    throw new Error("Every CAP_API_TOKEN_HASHES value must be a SHA-256 hex digest");
  }

  if (googleAuthMode === "service-account-json") {
    config.googleServiceAccountJsonB64 = required(
      "GOOGLE_SERVICE_ACCOUNT_JSON_B64",
      env.GOOGLE_SERVICE_ACCOUNT_JSON_B64,
    );
  }
  if (googleAuthMode === "oauth-refresh-token") {
    config.googleClientId = required("GOOGLE_CLIENT_ID", env.GOOGLE_CLIENT_ID);
    config.googleClientSecret = required("GOOGLE_CLIENT_SECRET", env.GOOGLE_CLIENT_SECRET);
    config.googleRefreshToken = required("GOOGLE_REFRESH_TOKEN", env.GOOGLE_REFRESH_TOKEN);
  }

  return config;
};
