import type { SheetsGateway } from "./sheets-gateway.js";

export interface SheetsGatewayFactory {
  create(refreshToken: string): SheetsGateway;
}
