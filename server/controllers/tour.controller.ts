import type { Request, Response } from "express";
import { withTransaction } from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { Tour, User } from "../models";
import { requireManager, requireMember, requireOpen, tourScope } from "../services/access.service";
import { audit } from "../services/audit.service";
import { notificationService } from "../services/notification.service";
import { transition } from "../services/tourLifecycle.service";
import type { TourRow, TourStatus } from "../types";
import { idParam, textQuery } from "../utils/request";

const STATUS_NEWS: Partial<Record<TourStatus, string>> = {
  ongoing: "has started",
  completed: "is complete. Thank you for travelling with us!",
  cancelled: "has been cancelled",
};

/** Rules that span several fields, checked on the tour as it will be after the change. */
const assertConsistent = (tour: Partial<TourRow>): void => {
  if (tour.start_date && tour.end_date && tour.end_date < tour.start_date) {
    throw new AppError(400, "End date cannot be before the start date");
  }
  if (
    tour.max_participants &&
    tour.planned_participants &&
    tour.max_participants < tour.planned_participants
  ) {
    throw new AppError(400, "Maximum participants cannot be below planned participants");
  }
};

async function findTour(id: number): Promise<TourRow> {
  const tour = await Tour.getTourById(id);
  if (!tour) throw new AppError(404, "Tour not found");
  return tour;
}

export const tourController = {
  async list(req: Request, res: Response): Promise<void> {
    const params: unknown[] = [];
    const tours = await Tour.list(tourScope(actorOf(req), "t.id", params), params, {
      status: textQuery(req, "status"),
      archived: req.query.archived === "true",
    });
    res.json({ success: true, data: tours });
  },

  async listJoinable(req: Request, res: Response): Promise<void> {
    res.json({ success: true, data: await Tour.listJoinable(actorOf(req).id) });
  },

  /** Members get the tour. Tourists may also preview a published tour before joining it. */
  async getById(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const id = idParam(req);
    try {
      const tour = await requireMember(actor, id);
      res.json({ success: true, data: { ...tour, is_member: true } });
    } catch (error) {
      const tour = actor.role === "tourist" ? await Tour.getTourById(id) : null;
      if (!tour || tour.status !== "planned" || tour.archived_at) throw error;
      res.json({ success: true, data: { ...tour, leader_email: null, is_member: false } });
    }
  },

  async create(req: Request, res: Response): Promise<void> {
    assertConsistent(req.body);
    const { id } = await Tour.create({
      ...req.body,
      status: "draft",
      created_by: actorOf(req).id,
    });
    await audit(req, { action: "CREATE", entity: "tour", entityId: id, after: req.body });
    res.status(201).json({ success: true, data: await findTour(id) });
  },

  async update(req: Request, res: Response): Promise<void> {
    const tour = await findTour(idParam(req));
    requireOpen(tour);
    const next = { ...tour, ...req.body };
    assertConsistent(next);
    if (tour.status !== "draft") {
      if (!next.start_date || !next.end_date) {
        throw new AppError(400, "A published tour needs both dates");
      }
      if (next.planned_participants !== tour.planned_participants) {
        throw new AppError(409, "The fee was fixed at publish, so the headcount cannot change");
      }
      if (next.max_participants && next.max_participants < tour.participant_count) {
        throw new AppError(409, `${tour.participant_count} people have already joined`);
      }
    }
    await Tour.updateById(tour.id, req.body);
    await audit(req, {
      action: "UPDATE",
      entity: "tour",
      entityId: tour.id,
      before: Object.fromEntries(
        Object.keys(req.body).map((key) => [key, tour[key as keyof TourRow]])
      ),
      after: req.body,
    });
    res.json({ success: true, data: await findTour(tour.id) });
  },

  async setStatus(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const { status } = req.body as { status: TourStatus };
    const { id } = await requireManager(actor, idParam(req));
    await withTransaction(async (db) => {
      await Tour.lock(id, db);
      const tour = (await Tour.getTourById(id, db))!;
      await transition(actor, tour, status, db);
      await Tour.setStatus(id, status, db);
      await audit(
        req,
        {
          action: "CHANGE_STATUS",
          entity: "tour",
          entityId: id,
          before: { status: tour.status },
          after: { status },
        },
        db
      );
    });
    const tour = await findTour(id);
    const news = STATUS_NEWS[status];
    if (news) {
      const audience = [
        ...(await notificationService.participantIds(id)),
        ...(await notificationService.guideIds(id)),
      ].filter((userId) => userId !== actor.id);
      await notificationService.notify(audience, {
        type: "TOUR",
        title: tour.name,
        message: `${tour.name} ${news}`,
        severity: status === "cancelled" ? "HIGH" : "LOW",
        tourId: id,
      });
    }
    res.json({ success: true, data: tour });
  },

  async assignLeader(req: Request, res: Response): Promise<void> {
    const tour = await findTour(idParam(req));
    requireOpen(tour);
    const leader = await User.findById(req.body.leader_id);
    if (!leader || leader.role !== "guide") throw new AppError(400, "Choose a user who is a guide");

    await Tour.updateById(tour.id, {
      assigned_leader_id: leader.id,
      leader_assigned_at: new Date(),
    });
    await audit(req, {
      action: "ASSIGN_GUIDE",
      entity: "tour",
      entityId: tour.id,
      before: { assigned_leader_id: tour.assigned_leader_id },
      after: { assigned_leader_id: leader.id },
    });
    await notificationService.notify([leader.id], {
      type: "TOUR",
      title: "New tour assigned",
      message: `You are now the guide for ${tour.name}`,
      tourId: tour.id,
    });
    res.json({ success: true, data: await findTour(tour.id) });
  },

  /** Only drafts can be without a guide: on a live tour, SOS alerts need someone to reach. */
  async unassignLeader(req: Request, res: Response): Promise<void> {
    const tour = await findTour(idParam(req));
    if (tour.status !== "draft") {
      throw new AppError(409, "A published tour needs a guide. Assign a different one instead.");
    }
    await Tour.updateById(tour.id, { assigned_leader_id: null, leader_assigned_at: null });
    await audit(req, {
      action: "UNASSIGN_GUIDE",
      entity: "tour",
      entityId: tour.id,
      before: { assigned_leader_id: tour.assigned_leader_id },
    });
    res.json({ success: true, data: await findTour(tour.id) });
  },

  async archive(req: Request, res: Response): Promise<void> {
    const tour = await findTour(idParam(req));
    if (tour.status !== "completed" && tour.status !== "cancelled") {
      throw new AppError(409, "Only completed or cancelled tours can be archived");
    }
    await Tour.updateById(tour.id, { archived_at: new Date() });
    await audit(req, { action: "ARCHIVE", entity: "tour", entityId: tour.id });
    res.json({ success: true, data: await findTour(tour.id) });
  },

  /** Deleting is only for drafts nothing has happened on. Everything else is archived. */
  async remove(req: Request, res: Response): Promise<void> {
    const tour = await findTour(idParam(req));
    if (tour.status !== "draft" || (await Tour.hasHistory(tour.id))) {
      throw new AppError(409, "Only unused drafts can be deleted. Cancel and archive this tour.");
    }
    await Tour.deleteById(tour.id);
    await audit(req, { action: "DELETE", entity: "tour", entityId: tour.id, before: tour });
    res.json({ success: true, message: "Draft deleted" });
  },

  async summary(req: Request, res: Response): Promise<void> {
    const tour = await requireManager(actorOf(req), idParam(req));
    res.json({ success: true, data: await Tour.getSummary(tour.id) });
  },
};
