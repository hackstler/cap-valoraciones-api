import type {
  GoogleConnectionRepository,
  LicenseRepository,
  OAuthStateRepository,
} from "../../application/ports/identity-repositories.js";
import type { GoogleConnection, LicenseAccount, OAuthState } from "../../domain/identity.js";
import type { DatabasePool } from "./postgres.js";

export class PostgresLicenseRepository implements LicenseRepository {
  constructor(private readonly db: DatabasePool) {}

  async findByTokenHash(tokenHash: string): Promise<LicenseAccount | null> {
    const result = await this.db.query<{
      user_id: string; license_id: string; email: string; user_status: LicenseAccount["userStatus"];
      license_status: LicenseAccount["licenseStatus"]; expires_at: Date | null;
    }>(`
      SELECT u.id AS user_id, l.id AS license_id, u.email,
             u.status AS user_status, l.status AS license_status, l.expires_at
      FROM licenses l
      JOIN users u ON u.id = l.user_id
      WHERE l.token_hash = $1
      LIMIT 1
    `, [tokenHash]);
    const row = result.rows[0];
    return row ? {
      userId: row.user_id,
      licenseId: row.license_id,
      email: row.email,
      userStatus: row.user_status,
      licenseStatus: row.license_status,
      expiresAt: row.expires_at,
    } : null;
  }

  async markUsed(licenseId: string): Promise<void> {
    await this.db.query("UPDATE licenses SET last_used_at = NOW(), updated_at = NOW() WHERE id = $1", [licenseId]);
  }
}

export class PostgresGoogleConnectionRepository implements GoogleConnectionRepository {
  constructor(private readonly db: DatabasePool) {}

  async findByUserId(userId: string): Promise<GoogleConnection | null> {
    const result = await this.db.query<{
      user_id: string; google_email: string; encrypted_refresh_token: string; scopes: string[];
    }>("SELECT user_id, google_email, encrypted_refresh_token, scopes FROM google_connections WHERE user_id = $1", [userId]);
    const row = result.rows[0];
    return row ? {
      userId: row.user_id,
      googleEmail: row.google_email,
      encryptedRefreshToken: row.encrypted_refresh_token,
      scopes: row.scopes,
    } : null;
  }

  async save(connection: GoogleConnection): Promise<void> {
    await this.db.query(`
      INSERT INTO google_connections (user_id, google_email, encrypted_refresh_token, scopes)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id) DO UPDATE SET
        google_email = EXCLUDED.google_email,
        encrypted_refresh_token = EXCLUDED.encrypted_refresh_token,
        scopes = EXCLUDED.scopes,
        updated_at = NOW()
    `, [connection.userId, connection.googleEmail, connection.encryptedRefreshToken, connection.scopes]);
  }

  async deleteByUserId(userId: string): Promise<void> {
    await this.db.query("DELETE FROM google_connections WHERE user_id = $1", [userId]);
  }
}

export class PostgresOAuthStateRepository implements OAuthStateRepository {
  constructor(private readonly db: DatabasePool) {}

  async create(stateHash: string, state: OAuthState): Promise<void> {
    await this.db.query(
      "INSERT INTO oauth_states (state_hash, user_id, expires_at) VALUES ($1, $2, $3)",
      [stateHash, state.userId, state.expiresAt],
    );
  }

  async consume(stateHash: string): Promise<OAuthState | null> {
    const result = await this.db.query<{ user_id: string; expires_at: Date }>(`
      UPDATE oauth_states SET used_at = NOW()
      WHERE state_hash = $1 AND used_at IS NULL AND expires_at > NOW()
      RETURNING user_id, expires_at
    `, [stateHash]);
    const row = result.rows[0];
    return row ? { userId: row.user_id, expiresAt: row.expires_at } : null;
  }

  async deleteExpired(): Promise<void> {
    await this.db.query("DELETE FROM oauth_states WHERE expires_at < NOW() OR used_at IS NOT NULL");
  }
}
