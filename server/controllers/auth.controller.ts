import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { withTransaction } from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { User } from "../models";
import { audit } from "../services/audit.service";
import { hashResetToken, issueTokens, verifyRefreshToken } from "../services/token.service";
import { createResetLink } from "../services/passwordReset.service";
import type { UserRow } from "../types";

const HASH_ROUNDS = 10;
// Compared against when the email is unknown, so response time does not reveal who has an account
const DUMMY_HASH = bcrypt.hashSync("no-such-user", HASH_ROUNDS);

const session = (user: UserRow) => ({
  ...issueTokens(user),
  user: { id: user.id, email: user.email, name: user.name, role: user.role },
});

export const authController = {
  /** Everyone starts as a tourist. Only an admin can grant another role. */
  async register(req: Request, res: Response): Promise<void> {
    const { email, password, name } = req.body;
    if (await User.findByEmail(email)) throw new AppError(409, "This email is already registered");

    const user = await User.create({
      email,
      name,
      password_hash: await bcrypt.hash(password, HASH_ROUNDS),
      role: "tourist",
    });
    res.status(201).json({ success: true, data: session(user) });
  },

  async login(req: Request, res: Response): Promise<void> {
    const { email, password } = req.body;
    const user = await User.findByEmail(email);
    const matches = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !matches) throw new AppError(401, "Incorrect email or password");
    res.json({ success: true, data: session(user) });
  },

  async refresh(req: Request, res: Response): Promise<void> {
    const payload = verifyRefreshToken(req.body.refreshToken);
    const user = payload && (await User.findById(payload.id));
    if (!user || user.token_version !== payload.tv) {
      throw new AppError(401, "Session expired. Please sign in again.");
    }
    res.json({ success: true, data: session(user) });
  },

  async getProfile(req: Request, res: Response): Promise<void> {
    res.json({ success: true, data: await User.findSafe(actorOf(req).id) });
  },

  async updateProfile(req: Request, res: Response): Promise<void> {
    const { id } = actorOf(req);
    await User.updateById(id, req.body);
    // Health details are personal, so log which fields changed but not their values
    await audit(req, {
      action: "UPDATE_PROFILE",
      entity: "user",
      entityId: id,
      after: { fields: Object.keys(req.body) },
    });
    res.json({ success: true, data: await User.findSafe(id) });
  },

  async changePassword(req: Request, res: Response): Promise<void> {
    const { id } = actorOf(req);
    const user = (await User.findById(id))!;
    if (!(await bcrypt.compare(req.body.currentPassword, user.password_hash))) {
      throw new AppError(400, "Current password is incorrect");
    }
    const updated = await User.setPassword(
      id,
      await bcrypt.hash(req.body.newPassword, HASH_ROUNDS)
    );
    await audit(req, { action: "CHANGE_PASSWORD", entity: "user", entityId: id });
    res.json({ success: true, message: "Password changed", data: session(updated) });
  },

  /** Always gives the same answer, so it cannot be used to find out who has an account. */
  async forgotPassword(req: Request, res: Response): Promise<void> {
    const user = await User.findByEmail(req.body.email);
    if (user) {
      const link = await createResetLink(user.id);
      // No email provider is configured yet. Never print live links outside development.
      if (process.env.NODE_ENV === "development") console.warn(`Password reset link: ${link}`);
    }
    res.json({
      success: true,
      message: "If the account exists, a reset has been requested.",
    });
  },

  async resetPassword(req: Request, res: Response): Promise<void> {
    const passwordHash = await bcrypt.hash(req.body.password, HASH_ROUNDS);
    await withTransaction(async (db) => {
      const { rows } = await db.query<{ user_id: number }>(
        `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP
         RETURNING user_id`,
        [hashResetToken(req.body.token)]
      );
      if (!rows[0]) throw new AppError(400, "This reset link is invalid or has expired");
      await User.setPassword(rows[0].user_id, passwordHash, db);
      await db.query(
        "UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND used_at IS NULL",
        [rows[0].user_id]
      );
    });
    res.json({ success: true, message: "Password updated. You can sign in now." });
  },
};
