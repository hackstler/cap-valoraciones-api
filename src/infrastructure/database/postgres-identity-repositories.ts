import type {
  AdminIdentityRepository,
  GoogleConnectionRepository,
  LicenseExpiryChange,
  LicenseRepository,
  OAuthStateRepository,
} from "../../application/ports/identity-repositories.js";
import type { AccountStatus, AdminLicense, AdminUser, GoogleConnection, LicenseAccount, OAuthState } from "../../domain/identity.js";
import type { DatabasePool } from "./postgres.js";

export class PostgresLicenseRepository implements LicenseRepository {
  constructor(private readonly db: DatabasePool) {}

  async findByTokenHash(tokenHash: string): Promise<LicenseAccount | null> {
    const result = await this.db.query<{
      user_id: string; license_id: string; email: string; display_name: string | null;
      user_status: LicenseAccount["userStatus"];
      license_status: LicenseAccount["licenseStatus"]; expires_at: Date | null;
    }>(`
      SELECT u.id AS user_id, l.id AS license_id, u.email, u.display_name,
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
      displayName: row.display_name,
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

export class PostgresAdminIdentityRepository implements AdminIdentityRepository {
  constructor(private readonly db: DatabasePool) {}

  async listUsers(): Promise<AdminUser[]> {
    const users = await this.db.query<{
      id: string; email: string; display_name: string | null; status: AccountStatus; created_at: Date; updated_at: Date;
      google_email: string | null; google_updated_at: Date | null;
    }>(`
      SELECT u.id, u.email, u.display_name, u.status, u.created_at, u.updated_at,
             gc.google_email, gc.updated_at AS google_updated_at
      FROM users u
      LEFT JOIN google_connections gc ON gc.user_id = u.id
      ORDER BY u.created_at ASC
    `);
    if (users.rows.length === 0) return [];

    const licenses = await this.db.query<{
      id: string; user_id: string; token_hash: string; status: AccountStatus; expires_at: Date | null;
      last_used_at: Date | null; created_at: Date;
    }>(`
      SELECT id, user_id, token_hash, status, expires_at, last_used_at, created_at
      FROM licenses
      WHERE user_id = ANY($1::uuid[])
      ORDER BY created_at DESC
    `, [users.rows.map(({ id }) => id)]);

    const licensesByUser = new Map<string, AdminLicense[]>();
    for (const license of licenses.rows) {
      const userLicenses = licensesByUser.get(license.user_id) || [];
      userLicenses.push({
        id: license.id,
        tokenHash: license.token_hash,
        status: license.status,
        expiresAt: license.expires_at,
        lastUsedAt: license.last_used_at,
        createdAt: license.created_at,
      });
      licensesByUser.set(license.user_id, userLicenses);
    }

    return users.rows.map((user): AdminUser => ({
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      status: user.status,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
      googleConnection: user.google_email && user.google_updated_at
        ? { googleEmail: user.google_email, updatedAt: user.google_updated_at }
        : null,
      licenses: licensesByUser.get(user.id) || [],
    }));
  }

  async createUserWithLicense(
    email: string,
    displayName: string | null,
    tokenHash: string,
    expiresAt: Date | null,
  ): Promise<AdminUser> {
    const client = await this.db.connect();
    try {
      await client.query("BEGIN");
      const created = await client.query<{ id: string }>(
        "INSERT INTO users (email, display_name) VALUES ($1, $2) RETURNING id",
        [email, displayName],
      );
      const user = created.rows[0];
      if (!user) throw new Error("User creation did not return an id");
      await client.query(
        "INSERT INTO licenses (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
        [user.id, tokenHash, expiresAt],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    const user = await this.findUserByEmail(email);
    if (!user) throw new Error("Created user could not be loaded");
    return user;
  }

  async findUserByEmail(email: string): Promise<AdminUser | null> {
    const users = await this.db.query<{
      id: string; email: string; display_name: string | null; status: AccountStatus; created_at: Date; updated_at: Date;
      google_email: string | null; google_updated_at: Date | null;
    }>(`
      SELECT u.id, u.email, u.display_name, u.status, u.created_at, u.updated_at,
             gc.google_email, gc.updated_at AS google_updated_at
      FROM users u
      LEFT JOIN google_connections gc ON gc.user_id = u.id
      WHERE LOWER(u.email) = LOWER($1)
      LIMIT 1
    `, [email]);
    const row = users.rows[0];
    if (!row) return null;

    const licenses = await this.db.query<{
      id: string; token_hash: string; status: AccountStatus; expires_at: Date | null;
      last_used_at: Date | null; created_at: Date;
    }>(`
      SELECT id, token_hash, status, expires_at, last_used_at, created_at
      FROM licenses
      WHERE user_id = $1
      ORDER BY created_at DESC
    `, [row.id]);

    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      googleConnection: row.google_email && row.google_updated_at
        ? { googleEmail: row.google_email, updatedAt: row.google_updated_at }
        : null,
      licenses: licenses.rows.map((license): AdminLicense => ({
        id: license.id,
        tokenHash: license.token_hash,
        status: license.status,
        expiresAt: license.expires_at,
        lastUsedAt: license.last_used_at,
        createdAt: license.created_at,
      })),
    };
  }

  async updateUserDisplayName(email: string, displayName: string | null): Promise<AdminUser | null> {
    const updated = await this.db.query<{ email: string }>(`
      UPDATE users SET display_name = $2, updated_at = NOW()
      WHERE LOWER(email) = LOWER($1)
      RETURNING email
    `, [email, displayName]);
    const row = updated.rows[0];
    return row ? this.findUserByEmail(row.email) : null;
  }

  async createLicense(userId: string, tokenHash: string, expiresAt: Date | null): Promise<void> {
    await this.db.query(
      "INSERT INTO licenses (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
      [userId, tokenHash, expiresAt],
    );
  }

  async updateUserStatus(email: string, status: AccountStatus): Promise<AdminUser | null> {
    const updated = await this.db.query<{ email: string }>(`
      UPDATE users SET status = $2, updated_at = NOW()
      WHERE LOWER(email) = LOWER($1)
      RETURNING email
    `, [email, status]);
    const row = updated.rows[0];
    return row ? this.findUserByEmail(row.email) : null;
  }

  async updateLicenseStatus(
    email: string,
    tokenHash: string,
    status: AccountStatus,
    expiry: LicenseExpiryChange,
  ): Promise<AdminUser | null> {
    const expiresAt = expiry.kind === "set" ? expiry.value : null;
    const updated = await this.db.query<{ email: string }>(`
      UPDATE licenses l
      SET status = $3,
          expires_at = CASE WHEN $4::boolean THEN $5::timestamptz ELSE l.expires_at END,
          updated_at = NOW()
      FROM users u
      WHERE l.user_id = u.id
        AND LOWER(u.email) = LOWER($1)
        AND l.token_hash = $2
      RETURNING u.email
    `, [email, tokenHash, status, expiry.kind === "set", expiresAt]);
    const row = updated.rows[0];
    return row ? this.findUserByEmail(row.email) : null;
  }

  async deleteGoogleConnectionByEmail(email: string): Promise<boolean> {
    const result = await this.db.query(`
      DELETE FROM google_connections gc
      USING users u
      WHERE gc.user_id = u.id AND LOWER(u.email) = LOWER($1)
    `, [email]);
    return (result.rowCount || 0) > 0;
  }
}
