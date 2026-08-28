export type AccountStatus = "ACTIVE" | "SUSPENDED" | "REVOKED";

export interface AuthenticatedUser {
  userId: string;
  licenseId: string;
  email: string;
}

export interface LicenseAccount {
  userId: string;
  licenseId: string;
  email: string;
  userStatus: AccountStatus;
  licenseStatus: AccountStatus;
  expiresAt: Date | null;
}

export interface GoogleConnection {
  userId: string;
  googleEmail: string;
  encryptedRefreshToken: string;
  scopes: string[];
}

export interface OAuthState {
  userId: string;
  expiresAt: Date;
}
