import type { Request, Response } from "express";
import pool, { withTransaction } from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { Incident } from "../models";
import { requireManager, requireMember, tourScope } from "../services/access.service";
import { audit } from "../services/audit.service";
import { notificationService } from "../services/notification.service";
import type { NotificationInput } from "../services/notification.service";
import type { IncidentRow } from "../types";
import { idParam, idQuery, textQuery } from "../utils/request";

/** Save the incident and its first timeline entry, then alert the tour's guide and all admins. */
async function report(
  req: Request,
  data: Partial<IncidentRow>,
  type: NotificationInput["type"],
  message: string
): Promise<IncidentRow> {
  const actor = actorOf(req);
  const tour = await requireMember(actor, data.tour_id!);
  const incident = await withTransaction(async (db) => {
    const row = await Incident.create({ ...data, reported_by: actor.id, status: "OPEN" }, db);
    await db.query(
      "INSERT INTO incident_timeline (incident_id, user_id, action) VALUES ($1, $2, 'REPORTED')",
      [row.id, actor.id]
    );
    await audit(req, { action: "REPORT", entity: "incident", entityId: row.id, after: data }, db);
    return row;
  });
  const staff = await notificationService.staffIds(tour.id).catch(() => []);
  await notificationService.notify(
    staff.filter((id) => id !== actor.id),
    {
      type,
      title: `${incident.title} (${tour.name})`,
      message,
      severity: incident.severity,
      tourId: tour.id,
    }
  );
  return incident;
}

async function findIncident(req: Request): Promise<IncidentRow> {
  const incident = await Incident.findById(idParam(req));
  if (!incident) throw new AppError(404, "Incident not found");
  return incident;
}

const at = (location?: string | null) => (location ? ` at ${location}` : "");

export const incidentController = {
  /** Tourists see only what they reported: incidents can contain other people's health details. */
  async list(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const params: unknown[] = [];
    const scope = tourScope(actor, "i.tour_id", params);
    params.push(
      idQuery(req, "tour_id") ?? null,
      textQuery(req, "status") ?? null,
      actor.role === "tourist" ? actor.id : null
    );
    const n = params.length;
    const { rows } = await pool.query(
      `SELECT i.*, t.name AS tour_name, u.name AS reported_by_name, r.name AS responded_by_name
       FROM incidents i JOIN tours t ON t.id = i.tour_id
       LEFT JOIN users u ON u.id = i.reported_by LEFT JOIN users r ON r.id = i.responded_by
       WHERE ${scope} AND ($${n - 2}::int IS NULL OR i.tour_id = $${n - 2})
         AND ($${n - 1}::text IS NULL OR i.status = $${n - 1})
         AND ($${n}::int IS NULL OR i.reported_by = $${n})
       ORDER BY i.status = 'RESOLVED', i.created_at DESC LIMIT 500`,
      params
    );
    res.json({ success: true, data: rows });
  },

  async getById(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const incident = await findIncident(req);
    await requireMember(actor, incident.tour_id);
    if (actor.role === "tourist" && incident.reported_by !== actor.id) {
      throw new AppError(404, "Incident not found");
    }
    const { rows } = await pool.query(
      `SELECT l.id, l.action, l.note, l.created_at, u.name AS user_name
       FROM incident_timeline l LEFT JOIN users u ON u.id = l.user_id
       WHERE l.incident_id = $1 ORDER BY l.created_at, l.id`,
      [incident.id]
    );
    res.json({ success: true, data: { ...incident, timeline: rows } });
  },

  async create(req: Request, res: Response): Promise<void> {
    const { tour_id, title, description, location, severity } = req.body;
    const incident = await report(
      req,
      { tour_id, title, description, location, severity, incident_type: "GENERAL" },
      "INCIDENT",
      `${actorOf(req).name}: ${description}`
    );
    res.status(201).json({ success: true, data: incident });
  },

  async triggerSOS(req: Request, res: Response): Promise<void> {
    const { tour_id, location, description } = req.body;
    const incident = await report(
      req,
      {
        tour_id,
        title: "SOS Emergency",
        description: description?.trim() || "SOS triggered without details",
        location,
        severity: "CRITICAL",
        incident_type: "SOS",
      },
      "SOS",
      `${actorOf(req).name} needs help${at(location)}`
    );
    res.status(201).json({ success: true, data: incident });
  },

  async reportHealth(req: Request, res: Response): Promise<void> {
    const { tour_id, health_category, description, location, severity } = req.body;
    const incident = await report(
      req,
      {
        tour_id,
        title: `Health issue: ${health_category.toLowerCase()}`,
        description,
        location,
        severity,
        incident_type: "HEALTH",
        health_category,
      },
      "HEALTH",
      `${actorOf(req).name}${at(location)}: ${description}`
    );
    res.status(201).json({ success: true, data: incident });
  },

  async respond(req: Request, res: Response): Promise<void> {
    await advance(req, res, "RESPONDED");
  },

  async resolve(req: Request, res: Response): Promise<void> {
    await advance(req, res, "RESOLVED", req.body.resolution_notes);
  },
};

/** Move an incident forward. The WHERE clause stops two people from claiming it at once. */
async function advance(
  req: Request,
  res: Response,
  action: "RESPONDED" | "RESOLVED",
  notes?: string
): Promise<void> {
  const actor = actorOf(req);
  const { id, tour_id } = await findIncident(req);
  await requireManager(actor, tour_id);
  const responding = action === "RESPONDED";

  const incident = await withTransaction(async (db) => {
    const { rows } = await db.query(
      responding
        ? `UPDATE incidents SET status = 'IN_PROGRESS', responded_by = $2,
             response_time = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1 AND status = 'OPEN' RETURNING *`
        : `UPDATE incidents SET status = 'RESOLVED', resolved_by = $2, resolution_notes = $3,
             resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1 AND status <> 'RESOLVED' RETURNING *`,
      responding ? [id, actor.id] : [id, actor.id, notes]
    );
    if (!rows[0]) {
      throw new AppError(409, responding ? "Someone is already on this" : "Already resolved");
    }
    await db.query(
      "INSERT INTO incident_timeline (incident_id, user_id, action, note) VALUES ($1, $2, $3, $4)",
      [id, actor.id, action, notes ?? null]
    );
    await audit(req, { action, entity: "incident", entityId: id, after: { notes } }, db);
    return rows[0];
  });

  if (incident.reported_by && incident.reported_by !== actor.id) {
    await notificationService.notify([incident.reported_by], {
      type: "INCIDENT",
      title: responding ? "Help is on the way" : "Incident resolved",
      message: responding
        ? `${actor.name} is responding to your report`
        : `${actor.name} resolved your report: ${notes}`,
      severity: responding ? "MEDIUM" : "LOW",
      tourId: tour_id,
    });
  }
  res.json({ success: true, data: incident });
}
