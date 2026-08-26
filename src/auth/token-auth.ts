import { createHash, timingSafeEqual } from "node:crypto";

const sha256 = (value: string): Buffer => createHash("sha256").update(value).digest();

export class TokenAuthorizer {
  private readonly allowedHashes: Buffer[];

  constructor(hashes: string[]) {
    this.allowedHashes = hashes.map((hash) => Buffer.from(hash, "hex"));
  }

  isAuthorized(authorizationHeader: string | undefined): boolean {
    if (!authorizationHeader?.startsWith("Bearer ")) return false;
    const token = authorizationHeader.slice("Bearer ".length).trim();
    if (!token) return false;

    const candidate = sha256(token);
    return this.allowedHashes.some(
      (allowed) => allowed.length === candidate.length && timingSafeEqual(allowed, candidate),
    );
  }
}
