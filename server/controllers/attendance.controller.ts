import type { Request, Response } from "express";
import pool, { withTransaction } from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { BaseModel, Participant } from "../models";
import {
  requireManager,
  requireMember,
  requireOpenManager,
  tourScope,
} from "../services/access.service";
import { audit } from "../services/audit.service";
import type { TourRow } from "../types";
import { isWithinGeofence } from "../utils/geofencing";
import { idParam, idQuery, isPlausibleToday, textQuery } from "../utils/request";
import { findCheckpoint } from "./checkpoint.controller";

const GEOFENCE_METERS = 500;
const LOCK_AFTER_MS = 24 * 60 * 60 * 1000;

const Attendance = new BaseModel<{
  id: number;
  tour_id: number;
  user_id: number;
  status: string;
  created_at: Date;
}>("attendance");

const requireRunning = (tour: TourRow, date: string): void => {
  if (tour.status !== "ongoing") {
    throw new AppError(409, "Attendance opens when the guide starts the tour");
  }
  if ((tour.start_date && date < tour.start_date) || (tour.end_date && date > tour.end_date)) {
    throw new AppError(400, "This date is outside the tour");
  }
};

const findRecord = async (req: Request) => {
  const record = await Attendance.findById(idParam(req));
  if (!record) throw new AppError(404, "Attendance record not found");
  return record;
};

export const attendanceController = {
  /** Tourists only ever see their own records. */
  async list(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const params: unknown[] = [];
    const scope = tourScope(actor, "a.tour_id", params);
    params.push(
      idQuery(req, "tour_id") ?? null,
      actor.role === "tourist" ? actor.id : (idQuery(req, "user_id") ?? null),
      textQuery(req, "date") ?? null
    );
    const n = params.length;
    const { rows } = await pool.query(
      `SELECT a.*, u.name AS user_name, c.name AS checkpoint_name, v.name AS verified_by_name
       FROM attendance a JOIN users u ON u.id = a.user_id
       LEFT JOIN checkpoints c ON c.id = a.checkpoint_id
       LEFT JOIN users v ON v.id = a.verified_by
       WHERE ${scope} AND ($${n - 2}::int IS NULL OR a.tour_id = $${n - 2})
         AND ($${n - 1}::int IS NULL OR a.user_id = $${n - 1})
         AND ($${n}::text IS NULL OR a.date::text = $${n})
       ORDER BY a.date DESC, a.created_at DESC LIMIT 1000`,
      params
    );
    res.json({ success: true, data: rows });
  },

  /** Self check-in. The server measures the distance; the browser's own check is only a hint. */
  async checkIn(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const { tour_id, checkpoint_id, location_lat, location_lng, date } = req.body;
    const tour = await requireMember(actor, tour_id);
    if (!isPlausibleToday(date)) throw new AppError(400, "You can only check in for today");
    requireRunning(tour, date);

    const checkpoint = await findCheckpoint(tour.id, checkpoint_id);
    const { isWithin, distance } = isWithinGeofence(
      location_lat,
      location_lng,
      Number(checkpoint.latitude),
      Number(checkpoint.longitude),
      GEOFENCE_METERS
    );
    if (!isWithin) {
      throw new AppError(
        400,
        `You are ${Math.round(distance)} m from ${checkpoint.name}. Move within ${GEOFENCE_METERS} m to check in.`
      );
    }

    const { rows } = await pool.query(
      `INSERT INTO attendance (user_id, tour_id, checkpoint_id, date, status, location_lat, location_lng)
       VALUES ($1, $2, $3, $4, 'present', $5, $6) ON CONFLICT DO NOTHING RETURNING *`,
      [actor.id, tour.id, checkpoint.id, date, location_lat, location_lng]
    );
    if (!rows[0]) throw new AppError(409, "Your attendance here is already recorded for today");
    await audit(req, { action: "CHECK_IN", entity: "attendance", entityId: rows[0].id });
    res.status(201).json({ success: true, data: rows[0] });
  },

  /** A guide marks someone. Marking again within 24 hours corrects the earlier entry. */
  async mark(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const { user_id, tour_id, checkpoint_id, date, status } = req.body;
    const tour = await requireOpenManager(actor, tour_id);
    requireRunning(tour, date);
    if (Date.parse(date) > Date.now() && !isPlausibleToday(date)) {
      throw new AppError(400, "Attendance cannot be marked for a future date");
    }
    if (!(await Participant.isActive(tour.id, user_id))) {
      throw new AppError(400, "This person is not a participant of the tour");
    }
    if (checkpoint_id) await findCheckpoint(tour.id, checkpoint_id);

    const { rows } = await pool.query(
      `INSERT INTO attendance
         (user_id, tour_id, checkpoint_id, date, status, verified_by, verification_time)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
       ON CONFLICT (tour_id, user_id, date, COALESCE(checkpoint_id, 0)) DO UPDATE
         SET status = $5, verified_by = $6, verification_time = CURRENT_TIMESTAMP
         WHERE attendance.created_at > CURRENT_TIMESTAMP - INTERVAL '24 hours'
       RETURNING *`,
      [user_id, tour.id, checkpoint_id ?? null, date, status, actor.id]
    );
    if (!rows[0]) throw new AppError(409, "This record is locked. An admin can correct it.");
    await audit(req, {
      action: "MARK",
      entity: "attendance",
      entityId: rows[0].id,
      after: { user_id, date, status },
    });
    res.status(201).json({ success: true, data: rows[0] });
  },

  async verify(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const record = await findRecord(req);
    await requireOpenManager(actor, record.tour_id);
    if (Date.now() - record.created_at.getTime() > LOCK_AFTER_MS) {
      throw new AppError(409, "This record is locked after 24 hours");
    }
    const verified = await Attendance.updateById(record.id, {
      verified_by: actor.id,
      verification_time: new Date(),
    });
    await audit(req, { action: "VERIFY", entity: "attendance", entityId: record.id });
    res.json({ success: true, data: verified });
  },

  /** Records lock after 24 hours or when the tour closes. Then only an admin with a reason may edit. */
  async update(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const { status, reason } = req.body;
    const record = await findRecord(req);
    const tour = await requireManager(actor, record.tour_id);
    const locked =
      Date.now() - record.created_at.getTime() > LOCK_AFTER_MS || tour.status !== "ongoing";
    if (locked && actor.role !== "admin") {
      throw new AppError(409, "This record is locked. An admin can correct it.");
    }
    if (locked && (reason?.length ?? 0) < 5) {
      throw new AppError(400, "Give a reason for changing a locked record");
    }

    const updated = await withTransaction(async (db) => {
      // Scoped to this transaction; read by the immutability trigger
      if (locked) await db.query("SET LOCAL app.attendance_override = 'on'");
      const row = await Attendance.updateById(
        record.id,
        { status, override_reason: locked ? reason : undefined },
        db
      );
      await audit(
        req,
        {
          action: locked ? "OVERRIDE" : "UPDATE",
          entity: "attendance",
          entityId: record.id,
          before: { status: record.status },
          after: { status, reason },
        },
        db
      );
      return row;
    });
    res.json({ success: true, data: updated });
  },
};
