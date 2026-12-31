import type { Request, Response } from "express";
import type { QueryResultRow } from "pg";
import pool from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import type { BaseModel } from "../models";
import { requireMember, requireOpenManager, tourScope } from "../services/access.service";
import { audit } from "../services/audit.service";
import type { TourRow } from "../types";
import { idParam, idQuery } from "../utils/request";

interface TourOwnedRow extends QueryResultRow {
  id: number;
  tour_id: number;
}

interface Options<Row extends TourOwnedRow> {
  table: string;
  /** Singular name, used in messages and the audit log. */
  entity: string;
  orderBy: string;
  /** Store the author in created_by. */
  tracksAuthor?: boolean;
  /** Check the row as it will be saved. */
  check?: (row: Record<string, unknown>, tour: TourRow) => void;
  afterCreate?: (row: Row, tour: TourRow, req: Request) => Promise<void>;
}

/**
 * Itineraries, announcements and safety protocols share one rule: tour members read them,
 * tour managers change them, and nobody changes them once the tour is closed.
 */
export function tourResourceController<Row extends TourOwnedRow>(
  model: BaseModel<Row>,
  options: Options<Row>
) {
  const { table, entity, orderBy } = options;

  const find = async (req: Request): Promise<Row> => {
    const row = await model.findById(idParam(req));
    if (!row) throw new AppError(404, `${entity} not found`);
    return row;
  };

  return {
    async list(req: Request, res: Response): Promise<void> {
      const params: unknown[] = [];
      const scope = tourScope(actorOf(req), "tour_id", params);
      params.push(idQuery(req, "tour_id") ?? null);
      const { rows } = await pool.query(
        `SELECT * FROM ${table}
         WHERE ${scope} AND ($${params.length}::int IS NULL OR tour_id = $${params.length})
         ORDER BY ${orderBy} LIMIT 500`,
        params
      );
      res.json({ success: true, data: rows });
    },

    async getById(req: Request, res: Response): Promise<void> {
      const row = await find(req);
      await requireMember(actorOf(req), row.tour_id);
      res.json({ success: true, data: row });
    },

    async create(req: Request, res: Response): Promise<void> {
      const tour = await requireOpenManager(actorOf(req), req.body.tour_id);
      options.check?.(req.body, tour);
      const row = await model.create(
        options.tracksAuthor ? { ...req.body, created_by: actorOf(req).id } : req.body
      );
      await audit(req, { action: "CREATE", entity, entityId: row.id, after: req.body });
      await options.afterCreate?.(row, tour, req);
      res.status(201).json({ success: true, data: row });
    },

    async update(req: Request, res: Response): Promise<void> {
      const before = await find(req);
      const tour = await requireOpenManager(actorOf(req), before.tour_id);
      options.check?.({ ...before, ...req.body }, tour);
      const row = await model.updateById(before.id, req.body);
      await audit(req, { action: "UPDATE", entity, entityId: before.id, before, after: req.body });
      res.json({ success: true, data: row });
    },

    async remove(req: Request, res: Response): Promise<void> {
      const before = await find(req);
      await requireOpenManager(actorOf(req), before.tour_id);
      await model.deleteById(before.id);
      await audit(req, { action: "DELETE", entity, entityId: before.id, before });
      res.json({ success: true, message: `${entity} deleted` });
    },
  };
}
