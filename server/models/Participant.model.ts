import pool from "../database/db";
import type { Db } from "../database/db";

/** Contact and health details are for tour staff only. */
export const Participant = {
  async list(tourId: number) {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.emergency_contact_name, u.emergency_contact_phone,
         u.health_notes, tp.joined_at
       FROM tour_participants tp JOIN users u ON u.id = tp.user_id
       WHERE tp.tour_id = $1 AND tp.status = 'active' ORDER BY u.name`,
      [tourId]
    );
    return rows;
  },

  async isActive(tourId: number, userId: number, db: Db = pool): Promise<boolean> {
    const { rowCount } = await db.query(
      "SELECT 1 FROM tour_participants WHERE tour_id = $1 AND user_id = $2 AND status = 'active'",
      [tourId, userId]
    );
    return rowCount === 1;
  },

  async activate(tourId: number, userId: number, addedBy: number, db: Db): Promise<void> {
    await db.query(
      `INSERT INTO tour_participants (tour_id, user_id, added_by) VALUES ($1, $2, $3)
       ON CONFLICT (tour_id, user_id)
       DO UPDATE SET status = 'active', added_by = $3, joined_at = CURRENT_TIMESTAMP`,
      [tourId, userId, addedBy]
    );
  },

  /** Keeps the row, so attendance history still has an owner. */
  async remove(tourId: number, userId: number): Promise<boolean> {
    const { rowCount } = await pool.query(
      `UPDATE tour_participants SET status = 'removed'
       WHERE tour_id = $1 AND user_id = $2 AND status = 'active'`,
      [tourId, userId]
    );
    return rowCount === 1;
  },
};
