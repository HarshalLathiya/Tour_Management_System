import type { Request, Response } from "express";
import pool, { withTransaction } from "../database/db";
import type { Db } from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { BaseModel, Tour } from "../models";
import { requireMember, requireOpenManager } from "../services/access.service";
import { audit } from "../services/audit.service";
import { idParam } from "../utils/request";

const Checkpoint = new BaseModel("checkpoints");

export const findCheckpoint = async (tourId: number, checkpointId: number, db: Db = pool) => {
  const { rows } = await db.query(
    `SELECT c.* FROM checkpoints c JOIN routes r ON r.id = c.route_id
     WHERE c.id = $1 AND r.tour_id = $2`,
    [checkpointId, tourId]
  );
  if (!rows[0]) throw new AppError(404, "Checkpoint not found on this tour");
  return rows[0];
};

/** Each tour has one route, created with its first checkpoint. */
async function routeFor(tourId: number, name: string, db: Db): Promise<number> {
  const existing = await db.query("SELECT id FROM routes WHERE tour_id = $1 ORDER BY id LIMIT 1", [
    tourId,
  ]);
  if (existing.rows[0]) return existing.rows[0].id;
  const created = await db.query(
    "INSERT INTO routes (tour_id, name) VALUES ($1, $2) RETURNING id",
    [tourId, name]
  );
  return created.rows[0].id;
}

export const checkpointController = {
  async list(req: Request, res: Response): Promise<void> {
    const tour = await requireMember(actorOf(req), idParam(req));
    const { rows } = await pool.query(
      `SELECT c.id, c.name, c.description, c.latitude::float, c.longitude::float, c.sequence_order
       FROM checkpoints c JOIN routes r ON r.id = c.route_id
       WHERE r.tour_id = $1 ORDER BY c.sequence_order, c.id`,
      [tour.id]
    );
    res.json({ success: true, data: rows });
  },

  async create(req: Request, res: Response): Promise<void> {
    const tour = await requireOpenManager(actorOf(req), idParam(req));
    const checkpoint = await withTransaction(async (db) => {
      await Tour.lock(tour.id, db);
      const routeId = await routeFor(tour.id, tour.name, db);
      const { rows } = await db.query(
        `INSERT INTO checkpoints (route_id, name, description, latitude, longitude, sequence_order)
         VALUES ($1, $2, $3, $4, $5, COALESCE($6::int,
           (SELECT COALESCE(MAX(sequence_order), 0) + 1 FROM checkpoints WHERE route_id = $1)))
         RETURNING *`,
        [
          routeId,
          req.body.name,
          req.body.description ?? null,
          req.body.latitude,
          req.body.longitude,
          req.body.sequence_order ?? null,
        ]
      );
      await audit(
        req,
        { action: "CREATE", entity: "checkpoint", entityId: rows[0].id, after: req.body },
        db
      );
      return rows[0];
    });
    res.status(201).json({ success: true, data: checkpoint });
  },

  async remove(req: Request, res: Response): Promise<void> {
    const tour = await requireOpenManager(actorOf(req), idParam(req));
    const checkpoint = await findCheckpoint(tour.id, idParam(req, "checkpointId"));
    const used = await pool.query("SELECT 1 FROM attendance WHERE checkpoint_id = $1 LIMIT 1", [
      checkpoint.id,
    ]);
    if (used.rowCount) throw new AppError(409, "This checkpoint already has attendance records");
    await Checkpoint.deleteById(checkpoint.id);
    await audit(req, {
      action: "DELETE",
      entity: "checkpoint",
      entityId: checkpoint.id,
      before: checkpoint,
    });
    res.json({ success: true, message: "Checkpoint removed" });
  },
};
