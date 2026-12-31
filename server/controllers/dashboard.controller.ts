import type { Request, Response } from "express";
import pool from "../database/db";
import { actorOf } from "../middleware/auth";
import { tourScope } from "../services/access.service";

export const dashboardController = {
  /** Headline numbers, limited to the tours the user can see. */
  async stats(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const params: unknown[] = [];
    const scope = tourScope(actor, "id", params);
    params.push(actor.role === "tourist" ? actor.id : null);
    const { rows } = await pool.query(
      `WITH visible AS (SELECT id, status FROM tours WHERE ${scope} AND archived_at IS NULL)
       SELECT
         (SELECT COUNT(*)::int FROM visible WHERE status = 'ongoing') AS ongoing,
         (SELECT COUNT(*)::int FROM visible WHERE status = 'planned') AS upcoming,
         (SELECT COUNT(*)::int FROM visible WHERE status = 'draft') AS drafts,
         (SELECT COUNT(*)::int FROM visible WHERE status = 'completed') AS completed,
         (SELECT COUNT(DISTINCT user_id)::int FROM tour_participants
          WHERE status = 'active' AND tour_id IN (SELECT id FROM visible)) AS participants,
         (SELECT COUNT(*)::int FROM incidents WHERE status <> 'RESOLVED'
            AND tour_id IN (SELECT id FROM visible)
            AND ($${params.length}::int IS NULL OR reported_by = $${params.length})) AS open_incidents`,
      params
    );
    res.json({ success: true, data: rows[0] });
  },
};
