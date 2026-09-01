import { createHash, timingSafeEqual } from "node:crypto";

export class AdminAuthenticationError extends Error {}

export class AdminKeyAuthenticator {
  private readonly expectedHash: Buffer;

  constructor(expectedHashHex: string) {
    if (!/^[a-f0-9]{64}$/i.test(expectedHashHex)) {
      throw new Error("ADMIN_API_KEY_HASH must be a SHA-256 hex digest");
    }
    this.expectedHash = Buffer.from(expectedHashHex, "hex");
  }

  authenticate(rawKey: string | undefined): void {
    if (!rawKey) throw new AdminAuthenticationError("Missing administration key");
    const receivedHash = createHash("sha256").update(rawKey).digest();
    if (!timingSafeEqual(receivedHash, this.expectedHash)) {
      throw new AdminAuthenticationError("Invalid administration key");
    }
  }
}
