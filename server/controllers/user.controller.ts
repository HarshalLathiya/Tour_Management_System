import type { Request, Response } from "express";
import pool, { withTransaction } from "../database/db";
import { AppError } from "../middleware/errorHandler";
import { User } from "../models";
import { audit } from "../services/audit.service";
import { createResetLink } from "../services/passwordReset.service";
import { idParam, textQuery } from "../utils/request";

export const userController = {
  async list(req: Request, res: Response): Promise<void> {
    const users = await User.list(textQuery(req, "role"), textQuery(req, "search"));
    res.json({ success: true, data: users });
  },

  async setRole(req: Request, res: Response): Promise<void> {
    const id = idParam(req);
    const { role } = req.body;
    await withTransaction(async (db) => {
      const admins = await User.countAdmins(db);
      const user = await User.findById(id, db);
      if (!user) throw new AppError(404, "User not found");
      if (user.role === "admin" && role !== "admin" && admins === 1) {
        throw new AppError(409, "The last admin cannot be demoted");
      }
      if (user.role === "guide" && role !== "guide") {
        const { rowCount } = await db.query(
          `SELECT 1 FROM tours WHERE assigned_leader_id = $1
             AND status IN ('draft', 'planned', 'ongoing') AND archived_at IS NULL LIMIT 1`,
          [id]
        );
        if (rowCount) throw new AppError(409, "Reassign this guide's active tours first");
      }
      await User.setRole(id, role, db);
      await audit(
        req,
        {
          action: "CHANGE_ROLE",
          entity: "user",
          entityId: id,
          before: { role: user.role },
          after: { role },
        },
        db
      );
    });
    res.json({ success: true, data: await User.findSafe(id) });
  },

  /** For helping someone who cannot sign in. The admin passes the link on personally. */
  async createResetLink(req: Request, res: Response): Promise<void> {
    const id = idParam(req);
    if (!(await User.findById(id, pool))) throw new AppError(404, "User not found");
    const link = await createResetLink(id);
    await audit(req, { action: "CREATE_RESET_LINK", entity: "user", entityId: id });
    res.status(201).json({ success: true, data: { link } });
  },
};
