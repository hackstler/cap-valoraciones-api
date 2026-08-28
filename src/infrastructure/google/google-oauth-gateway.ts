import { google } from "googleapis";
import type { GoogleAuthorization, GoogleOAuthGateway } from "../../application/ports/google-oauth-gateway.js";

const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/spreadsheets",
];

export class GoogleWebOAuthGateway implements GoogleOAuthGateway {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly redirectUri: string,
  ) {}

  buildAuthorizationUrl(state: string): string {
    const client = new google.auth.OAuth2(this.clientId, this.clientSecret, this.redirectUri);
    return client.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: true,
      scope: SCOPES,
      state,
    });
  }

  async exchangeCode(code: string): Promise<GoogleAuthorization> {
    const client = new google.auth.OAuth2(this.clientId, this.clientSecret, this.redirectUri);
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) {
      throw new Error("Google did not return a refresh token; revoke access and authorize again");
    }
    client.setCredentials(tokens);
    const userInfo = await google.oauth2({ version: "v2", auth: client }).userinfo.get();
    if (!userInfo.data.email) throw new Error("Google account email was not returned");
    return {
      refreshToken: tokens.refresh_token,
      googleEmail: userInfo.data.email,
      scopes: (tokens.scope || SCOPES.join(" ")).split(" ").filter(Boolean),
    };
  }
}
