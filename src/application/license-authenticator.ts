import { createHash } from "node:crypto";
import type { AuthenticatedUser } from "../domain/identity.js";
import type { LicenseRepository } from "./ports/identity-repositories.js";

export type LicenseAuthErrorCode = "INVALID_LICENSE" | "LICENSE_INACTIVE" | "LICENSE_EXPIRED";

export class LicenseAuthError extends Error {
  constructor(readonly code: LicenseAuthErrorCode, message: string) {
    super(message);
  }
}

const tokenHash = (token: string): string => createHash("sha256").update(token).digest("hex");

export class LicenseAuthenticator {
  constructor(private readonly licenses: LicenseRepository) {}

  async authenticate(authorizationHeader: string | undefined): Promise<AuthenticatedUser> {
    if (!authorizationHeader?.startsWith("Bearer ")) {
      throw new LicenseAuthError("INVALID_LICENSE", "Missing license token");
    }
    const token = authorizationHeader.slice("Bearer ".length).trim();
    if (!token) throw new LicenseAuthError("INVALID_LICENSE", "Missing license token");

    const account = await this.licenses.findByTokenHash(tokenHash(token));
    if (!account) throw new LicenseAuthError("INVALID_LICENSE", "Unknown license token");
    if (account.userStatus !== "ACTIVE" || account.licenseStatus !== "ACTIVE") {
      throw new LicenseAuthError("LICENSE_INACTIVE", "License is not active");
    }
    if (account.expiresAt && account.expiresAt.getTime() <= Date.now()) {
      throw new LicenseAuthError("LICENSE_EXPIRED", "License has expired");
    }
    await this.licenses.markUsed(account.licenseId);
    return {
      userId: account.userId,
      licenseId: account.licenseId,
      email: account.email,
      displayName: account.displayName,
    };
  }
}
