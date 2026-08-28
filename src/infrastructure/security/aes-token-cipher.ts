import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { TokenCipher } from "../../application/ports/token-cipher.js";

export class AesGcmTokenCipher implements TokenCipher {
  private readonly key: Buffer;

  constructor(base64Key: string) {
    this.key = Buffer.from(base64Key, "base64");
    if (this.key.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), ciphertext].map((value) => value.toString("base64url")).join(".");
  }

  decrypt(payload: string): string {
    const [ivValue, tagValue, ciphertextValue] = payload.split(".");
    if (!ivValue || !tagValue || !ciphertextValue) throw new Error("Encrypted token has an invalid format");
    const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(ivValue, "base64url"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextValue, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  }
}
