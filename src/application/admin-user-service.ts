import { createHash, randomBytes } from "node:crypto";
import type { AdminIdentityRepository, LicenseExpiryChange } from "./ports/identity-repositories.js";
import type { AccountStatus, AdminUser } from "../domain/identity.js";

export type AdminServiceErrorCode = "USER_ALREADY_EXISTS" | "USER_NOT_FOUND" | "LICENSE_NOT_FOUND";

export class AdminServiceError extends Error {
  constructor(readonly code: AdminServiceErrorCode, message: string) {
    super(message);
  }
}

export interface CreatedLicense {
  user: AdminUser;
  licenseToken: string;
}

const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");
const newCredential = (): { token: string; hash: string } => {
  const token = `cap_${randomBytes(32).toString("base64url")}`;
  return { token, hash: hashToken(token) };
};

export class AdminUserService {
  constructor(private readonly identities: AdminIdentityRepository) {}

  async createUser(email: string, expiresAt: Date | null, displayName: string | null): Promise<CreatedLicense> {
    if (await this.identities.findUserByEmail(email)) {
      throw new AdminServiceError("USER_ALREADY_EXISTS", "A user with this email already exists");
    }
    const credential = newCredential();
    const user = await this.identities.createUserWithLicense(email, displayName, credential.hash, expiresAt);
    return { user, licenseToken: credential.token };
  }

  async getUser(email: string): Promise<AdminUser> {
    const user = await this.identities.findUserByEmail(email);
    if (!user) throw new AdminServiceError("USER_NOT_FOUND", "User not found");
    return user;
  }

  async listUsers(): Promise<AdminUser[]> {
    return this.identities.listUsers();
  }

  async updateDisplayName(email: string, displayName: string | null): Promise<AdminUser> {
    const user = await this.identities.updateUserDisplayName(email, displayName);
    if (!user) throw new AdminServiceError("USER_NOT_FOUND", "User not found");
    return user;
  }

  async createLicense(email: string, expiresAt: Date | null): Promise<CreatedLicense> {
    const existing = await this.getUser(email);
    const credential = newCredential();
    await this.identities.createLicense(existing.id, credential.hash, expiresAt);
    return { user: await this.getUser(email), licenseToken: credential.token };
  }

  async updateUserStatus(email: string, status: AccountStatus): Promise<AdminUser> {
    const user = await this.identities.updateUserStatus(email, status);
    if (!user) throw new AdminServiceError("USER_NOT_FOUND", "User not found");
    return user;
  }

  async updateLicenseStatus(
    email: string,
    tokenHash: string,
    status: AccountStatus,
    expiry: LicenseExpiryChange,
  ): Promise<AdminUser> {
    const user = await this.identities.updateLicenseStatus(email, tokenHash, status, expiry);
    if (!user) throw new AdminServiceError("LICENSE_NOT_FOUND", "License not found for this user");
    return user;
  }

  async disconnectGoogle(email: string): Promise<void> {
    if (!await this.identities.deleteGoogleConnectionByEmail(email)) {
      throw new AdminServiceError("USER_NOT_FOUND", "User not found or Google was not connected");
    }
  }
}
