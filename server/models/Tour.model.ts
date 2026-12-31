import pool from "../database/db";
import type { Db } from "../database/db";
import type { TourRow, TourStatus } from "../types";
import { BaseModel } from "./BaseModel";

const TOUR_SELECT = `
  SELECT t.id, t.name, t.description, t.start_date, t.end_date, t.starting_point, t.destination,
    t.price, t.status, t.content, t.planned_participants, t.max_participants,
    t.assigned_leader_id, t.published_at, t.archived_at, t.created_by, t.created_at,
    u.name AS leader_name, u.email AS leader_email,
    (SELECT COUNT(*)::int FROM tour_participants tp
     WHERE tp.tour_id = t.id AND tp.status = 'active') AS participant_count
  FROM tours t LEFT JOIN users u ON u.id = t.assigned_leader_id`;

class TourModel extends BaseModel<TourRow> {
  constructor() {
    super("tours");
  }

  async getTourById(id: number, db: Db = pool): Promise<TourRow | null> {
    const { rows } = await db.query<TourRow>(`${TOUR_SELECT} WHERE t.id = $1`, [id]);
    return rows[0] ?? null;
  }

  /** `scope` is a trusted SQL condition from tourScope; its values are already in `params`. */
  async list(
    scope: string,
    params: unknown[],
    filters: { status?: string; archived?: boolean }
  ): Promise<TourRow[]> {
    params.push(filters.status ?? null);
    const { rows } = await pool.query<TourRow>(
      `${TOUR_SELECT}
       WHERE ${scope} AND ($${params.length}::text IS NULL OR t.status = $${params.length})
         AND t.archived_at IS ${filters.archived ? "NOT NULL" : "NULL"}
       ORDER BY CASE t.status WHEN 'ongoing' THEN 0 WHEN 'planned' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END,
         t.start_date, t.id`,
      params
    );
    return rows;
  }

  /** Published tours with free places that the tourist has not joined. */
  async listJoinable(userId: number): Promise<TourRow[]> {
    const { rows } = await pool.query<TourRow>(
      `SELECT * FROM (${TOUR_SELECT}
         WHERE t.status = 'planned' AND t.archived_at IS NULL AND t.start_date >= CURRENT_DATE
           AND NOT EXISTS (SELECT 1 FROM tour_participants tp
             WHERE tp.tour_id = t.id AND tp.user_id = $1 AND tp.status = 'active')) open_tours
       WHERE max_participants IS NULL OR participant_count < max_participants
       ORDER BY start_date`,
      [userId]
    );
    return rows;
  }

  /** Row lock that serialises joins and status changes on one tour. */
  async lock(id: number, db: Db): Promise<void> {
    await db.query("SELECT id FROM tours WHERE id = $1 FOR UPDATE", [id]);
  }

  async setStatus(id: number, status: TourStatus, db: Db): Promise<void> {
    await db.query(
      `UPDATE tours SET status = $1::varchar,
         published_at = CASE WHEN $1::varchar = 'planned' THEN CURRENT_TIMESTAMP ELSE published_at END
       WHERE id = $2`,
      [status, id]
    );
  }

  /** True once anything happened on the tour that must be kept. */
  async hasHistory(id: number): Promise<boolean> {
    const { rows } = await pool.query(
      `SELECT EXISTS (SELECT 1 FROM attendance WHERE tour_id = $1)
        OR EXISTS (SELECT 1 FROM incidents WHERE tour_id = $1)
        OR EXISTS (SELECT 1 FROM expenses WHERE tour_id = $1)
        OR EXISTS (SELECT 1 FROM daily_reports WHERE tour_id = $1) AS has_history`,
      [id]
    );
    return rows[0].has_history;
  }

  async getSummary(id: number) {
    const [attendance, expenses, incidents, reports] = await Promise.all([
      pool.query(
        `SELECT u.id, u.name,
           COUNT(*) FILTER (WHERE a.status = 'present')::int AS present,
           COUNT(*) FILTER (WHERE a.status = 'late')::int AS late,
           COUNT(*) FILTER (WHERE a.status = 'absent')::int AS absent
         FROM tour_participants tp JOIN users u ON u.id = tp.user_id
         LEFT JOIN attendance a ON a.user_id = u.id AND a.tour_id = tp.tour_id
         WHERE tp.tour_id = $1 AND tp.status = 'active' GROUP BY u.id, u.name ORDER BY u.name`,
        [id]
      ),
      pool.query(
        `SELECT category, SUM(amount) AS total FROM expenses
         WHERE tour_id = $1 GROUP BY category ORDER BY category`,
        [id]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status = 'RESOLVED')::int AS resolved,
           COUNT(*) FILTER (WHERE incident_type = 'SOS')::int AS sos
         FROM incidents WHERE tour_id = $1`,
        [id]
      ),
      pool.query("SELECT COUNT(*)::int AS total FROM daily_reports WHERE tour_id = $1", [id]),
    ]);
    return {
      attendance: attendance.rows,
      expenses: expenses.rows,
      incidents: incidents.rows[0],
      report_count: reports.rows[0].total,
    };
  }
}

export const Tour = new TourModel();
