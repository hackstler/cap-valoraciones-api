import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const required = (name: string, value: string | undefined): string => {
  if (!value?.trim()) throw new Error(`Missing ${name}`);
  return value.trim();
};

const extensionRoot = resolve(required("CAP_EXTENSION_ROOT", process.env.CAP_EXTENSION_ROOT));
const oauthConfigPath = resolve(extensionRoot, "background/config.oauth.local.js");
const apiConfigPath = resolve(extensionRoot, "background/config.js");
const oauthConfig = await readFile(oauthConfigPath, "utf8");

const readConstant = (name: string): string => {
  const match = oauthConfig.match(new RegExp(`const\\s+${name}\\s*=\\s*["']([^"']+)["']`));
  if (!match) throw new Error(`${name} not found in ${oauthConfigPath}`);
  return match[1];
};

const apiToken = `cap_${randomBytes(32).toString("base64url")}`;
const apiTokenHash = createHash("sha256").update(apiToken).digest("hex");
const extensionId = required("CAP_EXTENSION_ID", process.env.CAP_EXTENSION_ID);
const refreshToken = required("GOOGLE_REFRESH_TOKEN", process.env.GOOGLE_REFRESH_TOKEN);
const apiBaseUrl = process.env.CAP_API_BASE_URL?.trim() || "http://localhost:3000";

const envFile = [
  "PORT=3000",
  "LOG_LEVEL=debug",
  "LOG_REQUEST_BODIES=true",
  `CAP_API_TOKEN_HASHES=${apiTokenHash}`,
  `ALLOWED_ORIGINS=chrome-extension://${extensionId}`,
  "GOOGLE_AUTH_MODE=oauth-refresh-token",
  "GOOGLE_SERVICE_ACCOUNT_JSON_B64=",
  `GOOGLE_CLIENT_ID=${readConstant("OAUTH_CLIENT_ID")}`,
  `GOOGLE_CLIENT_SECRET=${readConstant("OAUTH_CLIENT_SECRET")}`,
  `GOOGLE_REFRESH_TOKEN=${refreshToken}`,
  "",
].join("\n");

const extensionConfig = [
  "// Local-only API configuration. This file is ignored by Git.",
  `const CAP_API_BASE_URL = ${JSON.stringify(apiBaseUrl)};`,
  `const CAP_API_TOKEN = ${JSON.stringify(apiToken)};`,
  "",
].join("\n");

await Promise.all([
  writeFile(resolve(process.cwd(), ".env"), envFile, { mode: 0o600 }),
  writeFile(apiConfigPath, extensionConfig, { mode: 0o600 }),
]);

console.log("Local backend and extension configuration created without printing credentials.");
