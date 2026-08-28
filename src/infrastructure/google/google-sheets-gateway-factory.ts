import { google } from "googleapis";
import type { SheetsGatewayFactory } from "../../application/ports/sheets-gateway-factory.js";
import type { SheetsGateway } from "../../application/ports/sheets-gateway.js";
import { GoogleSheetsGateway } from "./google-sheets-gateway.js";

export class GoogleSheetsGatewayFactory implements SheetsGatewayFactory {
  constructor(private readonly clientId: string, private readonly clientSecret: string) {}

  create(refreshToken: string): SheetsGateway {
    const auth = new google.auth.OAuth2(this.clientId, this.clientSecret);
    auth.setCredentials({ refresh_token: refreshToken });
    return new GoogleSheetsGateway(auth);
  }
}
