import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { pool } from "../config/database.js";

export type UserRole = "admin" | "technician";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface ManagedUser extends AuthUser {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdByUsername: string | null;
}

interface UserRow extends RowDataPacket {
  id: number;
  username: string;
  display_name: string;
  password_hash?: string;
  role: UserRole;
  is_active: number;
  created_at?: string;
  updated_at?: string;
  created_by_username?: string | null;
}

const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_MAX_MEMORY = 64 * 1024 * 1024;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      SCRYPT_KEY_LENGTH,
      {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: SCRYPT_MAX_MEMORY,
      },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey as Buffer);
      },
    );
  });
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function validateUsername(value: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(normalizeUsername(value));
}

export function validatePassword(value: string): string | null {
  if (value.length < 12) return "Password minimal 12 karakter.";
  if (value.length > 128) return "Password maksimal 128 karakter.";

  const classes = [
    /[a-z]/.test(value),
    /[A-Z]/.test(value),
    /[0-9]/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;

  if (classes < 3) {
    return "Password harus menggunakan minimal tiga kategori: huruf kecil, huruf besar, angka, atau simbol.";
  }

  return null;
}

export function isUserRole(value: unknown): value is UserRole {
  return value === "admin" || value === "technician";
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt);
  return [
    "scrypt",
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  try {
    const [algorithm, nRaw, rRaw, pRaw, saltRaw, hashRaw] = encoded.split("$");
    if (algorithm !== "scrypt" || !nRaw || !rRaw || !pRaw || !saltRaw || !hashRaw) {
      return false;
    }

    const n = Number(nRaw);
    const r = Number(rRaw);
    const p = Number(pRaw);
    if (
      !Number.isInteger(n) || n !== SCRYPT_N ||
      !Number.isInteger(r) || r !== 8 ||
      !Number.isInteger(p) || p !== 1
    ) {
      return false;
    }

    const salt = Buffer.from(saltRaw, "base64url");
    const expected = Buffer.from(hashRaw, "base64url");
    if (salt.length < 16 || expected.length !== SCRYPT_KEY_LENGTH) return false;

    const actual = await deriveKey(password, salt);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function ensureAuthSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ipsrs_users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      username VARCHAR(32) NOT NULL,
      display_name VARCHAR(80) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('admin', 'technician') NOT NULL DEFAULT 'technician',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_by INT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_ipsrs_users_username (username),
      KEY idx_ipsrs_users_role_active (role, is_active),
      CONSTRAINT fk_ipsrs_users_created_by
        FOREIGN KEY (created_by) REFERENCES ipsrs_users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ipsrs_sessions (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id INT UNSIGNED NOT NULL,
      token_hash CHAR(64) NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_ipsrs_sessions_token_hash (token_hash),
      KEY idx_ipsrs_sessions_user (user_id),
      KEY idx_ipsrs_sessions_expiry (expires_at),
      CONSTRAINT fk_ipsrs_sessions_user
        FOREIGN KEY (user_id) REFERENCES ipsrs_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function findUserByUsername(username: string): Promise<(AuthUser & { passwordHash: string; isActive: boolean }) | null> {
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, username, display_name, password_hash, role, is_active
     FROM ipsrs_users WHERE username = ? LIMIT 1`,
    [normalizeUsername(username)],
  );

  const row = rows[0];
  if (!row || !row.password_hash) return null;

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    passwordHash: row.password_hash,
    isActive: row.is_active === 1,
  };
}

export async function createSession(userId: number, sessionHours: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  await pool.execute(
    "DELETE FROM ipsrs_sessions WHERE expires_at <= NOW()",
  );
  await pool.execute(
    `INSERT INTO ipsrs_sessions (user_id, token_hash, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))`,
    [userId, tokenHash, sessionHours],
  );

  return token;
}

export async function getUserForSession(token: string): Promise<AuthUser | null> {
  if (!token || token.length > 128) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");

  const [rows] = await pool.execute<UserRow[]>(
    `SELECT u.id, u.username, u.display_name, u.role, u.is_active
     FROM ipsrs_sessions s
     INNER JOIN ipsrs_users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.is_active = 1
     LIMIT 1`,
    [tokenHash],
  );

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
  };
}

export async function revokeSession(token: string): Promise<void> {
  if (!token || token.length > 128) return;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await pool.execute("DELETE FROM ipsrs_sessions WHERE token_hash = ?", [tokenHash]);
}

export async function revokeUserSessions(userId: number): Promise<void> {
  await pool.execute("DELETE FROM ipsrs_sessions WHERE user_id = ?", [userId]);
}

export async function createManagedUser(input: {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
  createdBy: number | null;
}): Promise<number> {
  const username = normalizeUsername(input.username);
  const displayName = input.displayName.trim();

  if (!validateUsername(username)) {
    throw new Error("Username harus 3–32 karakter dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda minus.");
  }
  if (!displayName || displayName.length > 80) {
    throw new Error("Nama tampilan wajib diisi dan maksimal 80 karakter.");
  }
  const passwordError = validatePassword(input.password);
  if (passwordError) throw new Error(passwordError);

  const passwordHash = await hashPassword(input.password);
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO ipsrs_users (username, display_name, password_hash, role, is_active, created_by)
     VALUES (?, ?, ?, ?, 1, ?)`,
    [username, displayName, passwordHash, input.role, input.createdBy],
  );

  return result.insertId;
}

export async function listManagedUsers(): Promise<ManagedUser[]> {
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT u.id, u.username, u.display_name, u.role, u.is_active,
            DATE_FORMAT(u.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
            DATE_FORMAT(u.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at,
            creator.username AS created_by_username
     FROM ipsrs_users u
     LEFT JOIN ipsrs_users creator ON creator.id = u.created_by
     ORDER BY u.created_at DESC, u.id DESC`,
  );

  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    isActive: row.is_active === 1,
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? "",
    createdByUsername: row.created_by_username ?? null,
  }));
}

export async function updateManagedUser(input: {
  id: number;
  actorId: number;
  username?: string;
  displayName?: string;
  password?: string;
  role?: UserRole;
  isActive?: boolean;
}): Promise<void> {
  if (input.id === input.actorId) {
    throw new Error("Admin tidak dapat mengubah atau menonaktifkan akun yang sedang digunakan. Gunakan akun admin lain.");
  }

  const connection = await pool.getConnection();
  let adminLockAcquired = false;
  try {
    const [lockRows] = await connection.query<RowDataPacket[]>(
      "SELECT GET_LOCK('ipsrs_auth_admin_guard', 5) AS acquired",
    );
    adminLockAcquired = Number(lockRows[0]?.acquired ?? 0) === 1;
    if (!adminLockAcquired) throw new Error("Sistem sedang memproses perubahan akun lain. Coba kembali.");

    await connection.beginTransaction();
    const [rows] = await connection.execute<UserRow[]>(
      "SELECT id, username, display_name, role, is_active FROM ipsrs_users WHERE id = ? FOR UPDATE",
      [input.id],
    );
    const current = rows[0];
    if (!current) throw new Error("Akun tidak ditemukan.");

    const username = input.username === undefined ? current.username : normalizeUsername(input.username);
    const displayName = input.displayName === undefined ? current.display_name : input.displayName.trim();
    const role = input.role ?? current.role;
    const isActive = input.isActive ?? (current.is_active === 1);

    if (!validateUsername(username)) {
      throw new Error("Format username tidak valid.");
    }
    if (!displayName || displayName.length > 80) {
      throw new Error("Nama tampilan wajib diisi dan maksimal 80 karakter.");
    }

    let passwordHash: string | undefined;
    if (input.password !== undefined && input.password !== "") {
      const passwordError = validatePassword(input.password);
      if (passwordError) throw new Error(passwordError);
      passwordHash = await hashPassword(input.password);
    }

    if (current.role === "admin" && current.is_active === 1 && (role !== "admin" || !isActive)) {
      const [adminRows] = await connection.execute<RowDataPacket[]>(
        "SELECT COUNT(*) AS total FROM ipsrs_users WHERE role = 'admin' AND is_active = 1",
      );
      if (Number(adminRows[0]?.total ?? 0) <= 1) {
        throw new Error("Tidak dapat menurunkan role atau menonaktifkan admin terakhir yang aktif.");
      }
    }

    const fields = ["username = ?", "display_name = ?", "role = ?", "is_active = ?"];
    const values: Array<string | number> = [username, displayName, role, isActive ? 1 : 0];
    if (passwordHash) {
      fields.push("password_hash = ?");
      values.push(passwordHash);
    }
    values.push(input.id);

    await connection.execute(
      `UPDATE ipsrs_users SET ${fields.join(", ")}, updated_at = NOW() WHERE id = ?`,
      values,
    );

    if (
      passwordHash || username !== current.username ||
      role !== current.role || isActive !== (current.is_active === 1)
    ) {
      await connection.execute("DELETE FROM ipsrs_sessions WHERE user_id = ?", [input.id]);
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (adminLockAcquired) {
      try { await connection.query("SELECT RELEASE_LOCK('ipsrs_auth_admin_guard')"); } catch { /* connection is being released */ }
    }
    connection.release();
  }
}

export async function deleteManagedUser(id: number, actorId: number): Promise<void> {
  if (id === actorId) throw new Error("Admin tidak dapat menghapus akun yang sedang digunakan.");

  const connection = await pool.getConnection();
  let adminLockAcquired = false;
  try {
    const [lockRows] = await connection.query<RowDataPacket[]>(
      "SELECT GET_LOCK('ipsrs_auth_admin_guard', 5) AS acquired",
    );
    adminLockAcquired = Number(lockRows[0]?.acquired ?? 0) === 1;
    if (!adminLockAcquired) throw new Error("Sistem sedang memproses perubahan akun lain. Coba kembali.");

    await connection.beginTransaction();
    const [rows] = await connection.execute<UserRow[]>(
      "SELECT id, role, is_active FROM ipsrs_users WHERE id = ? FOR UPDATE",
      [id],
    );
    const target = rows[0];
    if (!target) throw new Error("Akun tidak ditemukan.");

    if (target.role === "admin" && target.is_active === 1) {
      const [adminRows] = await connection.execute<RowDataPacket[]>(
        "SELECT COUNT(*) AS total FROM ipsrs_users WHERE role = 'admin' AND is_active = 1",
      );
      if (Number(adminRows[0]?.total ?? 0) <= 1) {
        throw new Error("Admin terakhir yang aktif tidak dapat dihapus.");
      }
    }

    await connection.execute("DELETE FROM ipsrs_users WHERE id = ?", [id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (adminLockAcquired) {
      try { await connection.query("SELECT RELEASE_LOCK('ipsrs_auth_admin_guard')"); } catch { /* connection is being released */ }
    }
    connection.release();
  }
}
