import { createHash, randomBytes } from "node:crypto";
import type { GoogleOAuthGateway } from "./ports/google-oauth-gateway.js";
import type { GoogleConnectionRepository, OAuthStateRepository } from "./ports/identity-repositories.js";
import type { TokenCipher } from "./ports/token-cipher.js";

const hash = (value: string): string => createHash("sha256").update(value).digest("hex");

export class OAuthFlowError extends Error {}

export class GoogleOAuthService {
  constructor(
    private readonly oauth: GoogleOAuthGateway,
    private readonly states: OAuthStateRepository,
    private readonly connections: GoogleConnectionRepository,
    private readonly cipher: TokenCipher,
  ) {}

  async start(userId: string): Promise<{ authorizationUrl: string }> {
    await this.states.deleteExpired();
    const state = randomBytes(32).toString("base64url");
    await this.states.create(hash(state), {
      userId,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
    return { authorizationUrl: this.oauth.buildAuthorizationUrl(state) };
  }

  async complete(code: string, state: string): Promise<{ userId: string; googleEmail: string }> {
    if (!code || !state) throw new OAuthFlowError("Missing OAuth code or state");
    const pending = await this.states.consume(hash(state));
    if (!pending) throw new OAuthFlowError("OAuth state is invalid, expired or already used");

    const authorization = await this.oauth.exchangeCode(code);
    await this.connections.save({
      userId: pending.userId,
      googleEmail: authorization.googleEmail,
      encryptedRefreshToken: this.cipher.encrypt(authorization.refreshToken),
      scopes: authorization.scopes,
    });
    return { userId: pending.userId, googleEmail: authorization.googleEmail };
  }

  async status(userId: string): Promise<{ connected: boolean; googleEmail?: string }> {
    const connection = await this.connections.findByUserId(userId);
    return connection
      ? { connected: true, googleEmail: connection.googleEmail }
      : { connected: false };
  }

  async disconnect(userId: string): Promise<void> {
    await this.connections.deleteByUserId(userId);
  }
}
