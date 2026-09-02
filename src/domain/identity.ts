export type AccountStatus = "ACTIVE" | "SUSPENDED" | "REVOKED";

export interface AuthenticatedUser {
  userId: string;
  licenseId: string;
  email: string;
  displayName: string | null;
}

export interface LicenseAccount {
  userId: string;
  licenseId: string;
  email: string;
  displayName: string | null;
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

export interface AdminLicense {
  id: string;
  tokenHash: string;
  status: AccountStatus;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string | null;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
  googleConnection: { googleEmail: string; updatedAt: Date } | null;
  licenses: AdminLicense[];
}
