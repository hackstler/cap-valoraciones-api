export interface GoogleAuthorization {
  refreshToken: string;
  googleEmail: string;
  scopes: string[];
}

export interface GoogleOAuthGateway {
  buildAuthorizationUrl(state: string): string;
  exchangeCode(code: string): Promise<GoogleAuthorization>;
}
