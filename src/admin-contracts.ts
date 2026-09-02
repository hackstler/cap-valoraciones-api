import type { LicenseExpiryChange } from "./application/ports/identity-repositories.js";
import type { AccountStatus } from "./domain/identity.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const record = (value: unknown): Record<string, unknown> => {
  if (!isRecord(value)) throw new Error("body must be an object");
  return value;
};

export const parseEmail = (value: unknown): string => {
  if (typeof value !== "string") throw new Error("email must be a string");
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("email must be valid");
  return email;
};

const parseExpiryValue = (value: unknown): Date | null => {
  if (value === null || value === "") return null;
  if (typeof value !== "string") throw new Error("expiresAt must be an ISO date string or null");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("expiresAt must be a valid ISO date string");
  return date;
};

const parseStatus = (value: unknown): AccountStatus => {
  if (value !== "ACTIVE" && value !== "SUSPENDED" && value !== "REVOKED") {
    throw new Error("status must be ACTIVE, SUSPENDED or REVOKED");
  }
  return value;
};

const parseDisplayName = (value: unknown): string | null => {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new Error("displayName must be a string or null");
  const displayName = value.trim();
  if (!displayName) return null;
  if (displayName.length > 120) throw new Error("displayName must have at most 120 characters");
  return displayName;
};

export const parseCreateIdentityRequest = (value: unknown): {
  email: string;
  displayName: string | null;
  expiresAt: Date | null;
} => {
  const body = record(value);
  return {
    email: parseEmail(body.email),
    displayName: parseDisplayName(body.displayName),
    expiresAt: body.expiresAt === undefined ? null : parseExpiryValue(body.expiresAt),
  };
};

export const parseUserProfileRequest = (value: unknown): { email: string; displayName: string | null } => {
  const body = record(value);
  if (!Object.hasOwn(body, "displayName")) throw new Error("displayName is required");
  return { email: parseEmail(body.email), displayName: parseDisplayName(body.displayName) };
};

export const parseUserStatusRequest = (value: unknown): { email: string; status: AccountStatus } => {
  const body = record(value);
  return { email: parseEmail(body.email), status: parseStatus(body.status) };
};

export const parseLicenseStatusRequest = (value: unknown): {
  email: string;
  tokenHash: string;
  status: AccountStatus;
  expiry: LicenseExpiryChange;
} => {
  const body = record(value);
  if (typeof body.tokenHash !== "string" || !/^[a-f0-9]{64}$/i.test(body.tokenHash)) {
    throw new Error("tokenHash must be a SHA-256 hex digest");
  }
  return {
    email: parseEmail(body.email),
    tokenHash: body.tokenHash.toLowerCase(),
    status: parseStatus(body.status),
    expiry: Object.hasOwn(body, "expiresAt")
      ? { kind: "set", value: parseExpiryValue(body.expiresAt) }
      : { kind: "preserve" },
  };
};
