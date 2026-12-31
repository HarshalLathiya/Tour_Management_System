import type { Request, Response } from "express";
import { withTransaction } from "../database/db";
import type { Db } from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { Participant, Tour, User } from "../models";
import { requireManager, requireMember, requireOpen } from "../services/access.service";
import { audit } from "../services/audit.service";
import { idParam } from "../utils/request";

/** The row lock stops two people from taking the last place at the same time. */
async function enrol(tourId: number, userId: number, addedBy: number, db: Db): Promise<void> {
  await Tour.lock(tourId, db);
  const tour = await Tour.getTourById(tourId, db);
  if (!tour) throw new AppError(404, "Tour not found");
  requireOpen(tour);
  if (await Participant.isActive(tourId, userId, db)) {
    throw new AppError(409, "Already on this tour");
  }
  if (tour.max_participants && tour.participant_count >= tour.max_participants) {
    throw new AppError(409, "This tour is full");
  }
  await Participant.activate(tourId, userId, addedBy, db);
}

export const participantController = {
  async list(req: Request, res: Response): Promise<void> {
    const tour = await requireManager(actorOf(req), idParam(req));
    res.json({ success: true, data: await Participant.list(tour.id) });
  },

  async add(req: Request, res: Response): Promise<void> {
    const tourId = idParam(req);
    const user = await User.findByEmail(req.body.email);
    if (!user) throw new AppError(404, "No account uses this email. Ask them to register first.");
    if (user.role !== "tourist") throw new AppError(400, "Only tourists can join as participants");
    await withTransaction(async (db) => {
      await enrol(tourId, user.id, actorOf(req).id, db);
      await audit(
        req,
        {
          action: "ADD_PARTICIPANT",
          entity: "tour",
          entityId: tourId,
          after: { user_id: user.id },
        },
        db
      );
    });
    res.status(201).json({ success: true, data: await Participant.list(tourId) });
  },

  async remove(req: Request, res: Response): Promise<void> {
    const tour = await requireManager(actorOf(req), idParam(req));
    requireOpen(tour);
    const userId = idParam(req, "userId");
    if (!(await Participant.remove(tour.id, userId))) {
      throw new AppError(404, "Participant not found");
    }
    await audit(req, {
      action: "REMOVE_PARTICIPANT",
      entity: "tour",
      entityId: tour.id,
      before: { user_id: userId },
    });
    res.json({ success: true, data: await Participant.list(tour.id) });
  },

  async join(req: Request, res: Response): Promise<void> {
    const tourId = idParam(req);
    const actor = actorOf(req);
    const tour = await Tour.getTourById(tourId);
    if (!tour || tour.status === "draft") throw new AppError(404, "Tour not found");
    if (tour.status !== "planned") throw new AppError(409, "This tour is not open for joining");
    await withTransaction((db) => enrol(tourId, actor.id, actor.id, db));
    await audit(req, { action: "JOIN", entity: "tour", entityId: tourId });
    res.status(201).json({ success: true, message: `You joined ${tour.name}` });
  },

  async leave(req: Request, res: Response): Promise<void> {
    const actor = actorOf(req);
    const tour = await requireMember(actor, idParam(req));
    if (tour.status !== "planned") {
      throw new AppError(409, "You can only leave before the tour starts. Contact your guide.");
    }
    await Participant.remove(tour.id, actor.id);
    await audit(req, { action: "LEAVE", entity: "tour", entityId: tour.id });
    res.json({ success: true, message: `You left ${tour.name}` });
  },
};
