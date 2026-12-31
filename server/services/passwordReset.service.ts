import pool from "../database/db";
import { createResetToken, hashResetToken } from "./token.service";

/** Creates a single-use link that is valid for one hour. */
export async function createResetLink(userId: number): Promise<string> {
  const token = createResetToken();
  await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP + INTERVAL '1 hour')`,
    [userId, hashResetToken(token)]
  );
  const frontend = process.env.FRONTEND_URL || "http://localhost:3000";
  return `${frontend}/auth/update-password?token=${token}`;
}
