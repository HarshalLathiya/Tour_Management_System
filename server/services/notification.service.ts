import type { Response } from "express";
import pool from "../database/db";
import type { Severity } from "../types";

export interface NotificationInput {
  type: "SOS" | "HEALTH" | "INCIDENT" | "ANNOUNCEMENT" | "TOUR";
  title: string;
  message: string;
  severity?: Severity;
  tourId?: number;
}

/**
 * Notifications are stored first and then pushed to open connections, so people who are offline
 * still see them later. Connections live in this process: running several API instances would
 * need a shared channel such as Postgres LISTEN/NOTIFY.
 */
class NotificationService {
  private connections = new Map<number, Set<Response>>();

  /** One user may have several tabs or devices open. */
  connect(userId: number, res: Response): void {
    const open = this.connections.get(userId) ?? new Set<Response>();
    open.add(res);
    this.connections.set(userId, open);
    res.on("close", () => {
      open.delete(res);
      if (open.size === 0 && this.connections.get(userId) === open) this.connections.delete(userId);
    });
  }

  /** Delivery problems are logged, never thrown: they must not undo the action being announced. */
  async notify(userIds: number[], input: NotificationInput): Promise<void> {
    const recipients = [...new Set(userIds)];
    if (recipients.length === 0) return;
    try {
      const { rows } = await pool.query(
        `INSERT INTO notifications (user_id, type, title, message, severity, tour_id)
         SELECT unnest($1::int[]), $2, $3, $4, $5, $6 RETURNING *`,
        [
          recipients,
          input.type,
          input.title.slice(0, 255),
          input.message,
          input.severity ?? "LOW",
          input.tourId ?? null,
        ]
      );
      for (const row of rows) {
        this.connections
          .get(row.user_id)
          ?.forEach((res) => res.write(`data: ${JSON.stringify(row)}\n\n`));
      }
    } catch (error) {
      console.error("Failed to deliver notification:", error);
    }
  }

  async adminIds(): Promise<number[]> {
    const { rows } = await pool.query("SELECT id FROM users WHERE role = 'admin'");
    return rows.map((row) => row.id);
  }

  async allStaffIds(): Promise<number[]> {
    const { rows } = await pool.query("SELECT id FROM users WHERE role IN ('admin', 'guide')");
    return rows.map((row) => row.id);
  }

  async guideIds(tourId: number): Promise<number[]> {
    const { rows } = await pool.query(
      "SELECT assigned_leader_id AS id FROM tours WHERE id = $1 AND assigned_leader_id IS NOT NULL",
      [tourId]
    );
    return rows.map((row) => row.id);
  }

  async staffIds(tourId: number): Promise<number[]> {
    return [...(await this.guideIds(tourId)), ...(await this.adminIds())];
  }

  async participantIds(tourId: number): Promise<number[]> {
    const { rows } = await pool.query(
      "SELECT user_id AS id FROM tour_participants WHERE tour_id = $1 AND status = 'active'",
      [tourId]
    );
    return rows.map((row) => row.id);
  }
}

export const notificationService = new NotificationService();
