import pool from "../database/db";
import type { Db } from "../database/db";
import type { SafeUser, UserRole, UserRow } from "../types";
import { BaseModel } from "./BaseModel";

const SAFE_COLUMNS = `id, email, name, role, phone, emergency_contact_name,
  emergency_contact_phone, health_notes, created_at`;

class UserModel extends BaseModel<UserRow> {
  constructor() {
    super("users");
  }

  async findByEmail(email: string): Promise<UserRow | null> {
    const { rows } = await pool.query<UserRow>("SELECT * FROM users WHERE LOWER(email) = $1", [
      email.toLowerCase(),
    ]);
    return rows[0] ?? null;
  }

  async findSafe(id: number): Promise<SafeUser | null> {
    const { rows } = await pool.query<SafeUser>(`SELECT ${SAFE_COLUMNS} FROM users WHERE id = $1`, [
      id,
    ]);
    return rows[0] ?? null;
  }

  async list(role?: string, search?: string): Promise<Partial<SafeUser>[]> {
    const { rows } = await pool.query(
      `SELECT id, email, name, role, phone, created_at FROM users
       WHERE ($1::text IS NULL OR role = $1)
         AND ($2::text IS NULL OR name ILIKE '%' || $2 || '%' OR email ILIKE '%' || $2 || '%')
       ORDER BY name LIMIT 500`,
      [role ?? null, search ?? null]
    );
    return rows;
  }

  async countAdmins(db: Db): Promise<number> {
    // Locks the admin rows so two concurrent demotions cannot remove the last admin
    const { rows } = await db.query("SELECT id FROM users WHERE role = 'admin' FOR UPDATE");
    return rows.length;
  }

  async setRole(id: number, role: UserRole, db: Db): Promise<void> {
    await db.query("UPDATE users SET role = $1 WHERE id = $2", [role, id]);
  }

  /** Changing the password signs out every existing session. */
  async setPassword(id: number, passwordHash: string, db: Db = pool): Promise<UserRow> {
    const { rows } = await db.query<UserRow>(
      `UPDATE users SET password_hash = $1, token_version = token_version + 1
       WHERE id = $2 RETURNING *`,
      [passwordHash, id]
    );
    return rows[0];
  }
}

export const User = new UserModel();
