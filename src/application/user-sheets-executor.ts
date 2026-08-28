import type { GoogleConnectionRepository } from "./ports/identity-repositories.js";
import type { TokenCipher } from "./ports/token-cipher.js";
import type { SheetsGatewayFactory } from "./ports/sheets-gateway-factory.js";
import { ValuationSheetService } from "./valuation-sheet-service.js";

export class GoogleAuthorizationRequiredError extends Error {
  constructor(message = "Google authorization is required") {
    super(message);
  }
}

const isInvalidGrant = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return /invalid_grant|invalid credentials|unauthorized_client/i.test(message);
};

export class UserSheetsExecutor {
  constructor(
    private readonly connections: GoogleConnectionRepository,
    private readonly cipher: TokenCipher,
    private readonly gateways: SheetsGatewayFactory,
  ) {}

  async execute<T>(userId: string, operation: (sheets: ValuationSheetService) => Promise<T>): Promise<T> {
    const connection = await this.connections.findByUserId(userId);
    if (!connection) throw new GoogleAuthorizationRequiredError();
    const refreshToken = this.cipher.decrypt(connection.encryptedRefreshToken);
    const service = new ValuationSheetService(this.gateways.create(refreshToken));
    try {
      return await operation(service);
    } catch (error) {
      if (isInvalidGrant(error)) {
        await this.connections.deleteByUserId(userId);
        throw new GoogleAuthorizationRequiredError("Google authorization expired; reconnect the account");
      }
      throw error;
    }
  }
}
