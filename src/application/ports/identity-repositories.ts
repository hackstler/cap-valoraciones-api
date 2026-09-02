import type { AccountStatus, AdminUser, GoogleConnection, LicenseAccount, OAuthState } from "../../domain/identity.js";

export interface LicenseRepository {
  findByTokenHash(tokenHash: string): Promise<LicenseAccount | null>;
  markUsed(licenseId: string): Promise<void>;
}

export interface GoogleConnectionRepository {
  findByUserId(userId: string): Promise<GoogleConnection | null>;
  save(connection: GoogleConnection): Promise<void>;
  deleteByUserId(userId: string): Promise<void>;
}

export interface OAuthStateRepository {
  create(stateHash: string, state: OAuthState): Promise<void>;
  consume(stateHash: string): Promise<OAuthState | null>;
  deleteExpired(): Promise<void>;
}

export type LicenseExpiryChange =
  | { kind: "preserve" }
  | { kind: "set"; value: Date | null };

export interface AdminIdentityRepository {
  createUserWithLicense(email: string, displayName: string | null, tokenHash: string, expiresAt: Date | null): Promise<AdminUser>;
  listUsers(): Promise<AdminUser[]>;
  findUserByEmail(email: string): Promise<AdminUser | null>;
  updateUserDisplayName(email: string, displayName: string | null): Promise<AdminUser | null>;
  createLicense(userId: string, tokenHash: string, expiresAt: Date | null): Promise<void>;
  updateUserStatus(email: string, status: AccountStatus): Promise<AdminUser | null>;
  updateLicenseStatus(
    email: string,
    tokenHash: string,
    status: AccountStatus,
    expiry: LicenseExpiryChange,
  ): Promise<AdminUser | null>;
  deleteGoogleConnectionByEmail(email: string): Promise<boolean>;
}
