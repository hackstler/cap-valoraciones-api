import type { GoogleConnection, LicenseAccount, OAuthState } from "../../domain/identity.js";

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
