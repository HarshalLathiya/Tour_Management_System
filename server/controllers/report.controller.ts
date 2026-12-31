import type { Request, Response } from "express";
import pool from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { requireManager, requireOpenManager } from "../services/access.service";
import { audit } from "../services/audit.service";
import { idParam, isPlausibleToday, textQuery } from "../utils/request";

export const reportController = {
  async list(req: Request, res: Response): Promise<void> {
    const tour = await requireManager(actorOf(req), idParam(req));
    const { rows } = await pool.query(
      `SELECT r.*, u.name AS author_name FROM daily_reports r LEFT JOIN users u ON u.id = r.author_id
       WHERE r.tour_id = $1
         AND ($2::text IS NULL OR r.summary ILIKE '%' || $2 || '%' OR r.issues ILIKE '%' || $2 || '%')
       ORDER BY r.report_date DESC`,
      [tour.id, textQuery(req, "search") ?? null]
    );
    res.json({ success: true, data: rows });
  },

  /** One report per day. Saving the same day again updates it. */
  async save(req: Request, res: Response): Promise<void> {
    const tour = await requireOpenManager(actorOf(req), idParam(req));
    const { report_date, summary, issues } = req.body;
    if (tour.status !== "ongoing") {
      throw new AppError(409, "Reports can only be written while the tour is running");
    }
    if (
      (tour.start_date && report_date < tour.start_date) ||
      (Date.parse(report_date) > Date.now() && !isPlausibleToday(report_date))
    ) {
      throw new AppError(400, "Choose a date between the tour start and today");
    }
    const { rows } = await pool.query(
      `INSERT INTO daily_reports (tour_id, author_id, report_date, summary, issues)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (tour_id, report_date) DO UPDATE
         SET author_id = $2, summary = $4, issues = $5, updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [tour.id, actorOf(req).id, report_date, summary, issues ?? null]
    );
    await audit(req, {
      action: "SAVE",
      entity: "daily_report",
      entityId: rows[0].id,
      after: req.body,
    });
    res.status(201).json({ success: true, data: rows[0] });
  },
};
