import { google, type Auth } from "googleapis";
import type { AppConfig } from "./config.js";

const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

export const createGoogleAuth = (config: AppConfig): Auth.GoogleAuth | Auth.OAuth2Client => {
  if (config.googleAuthMode === "oauth-refresh-token") {
    const client = new google.auth.OAuth2(config.googleClientId, config.googleClientSecret);
    client.setCredentials({ refresh_token: config.googleRefreshToken });
    return client;
  }

  if (config.googleAuthMode === "service-account-json") {
    const raw = Buffer.from(config.googleServiceAccountJsonB64!, "base64").toString("utf8");
    let credentials: Auth.JWTInput;
    try {
      credentials = JSON.parse(raw) as Auth.JWTInput;
    } catch {
      throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON_B64 is not valid base64-encoded JSON");
    }
    return new google.auth.GoogleAuth({ credentials, scopes: [SHEETS_SCOPE] });
  }

  return new google.auth.GoogleAuth({ scopes: [SHEETS_SCOPE] });
};
