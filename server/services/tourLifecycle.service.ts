import type { Db } from "../database/db";
import { AppError } from "../middleware/errorHandler";
import { Budget } from "../models/Budget.model";
import type { Actor, TourRow, TourStatus } from "../types";

const DAY_MS = 24 * 60 * 60 * 1000;

const TRANSITIONS: Record<TourStatus, TourStatus[]> = {
  draft: ["planned", "cancelled"],
  planned: ["ongoing", "cancelled"],
  ongoing: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

/** Publishing opens a tour to tourists, so everything they rely on must be in place. */
async function publish(tour: TourRow, db: Db): Promise<void> {
  const budget = await Budget.findByTour(tour.id, db);
  const missing = [
    !tour.start_date && "start date",
    !tour.end_date && "end date",
    !tour.assigned_leader_id && "guide",
    !tour.planned_participants && "planned participants",
    (!budget || Number(budget.total_amount) <= 0) && "budget",
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new AppError(400, `Add these before publishing: ${missing.join(", ")}`);
  }
  if (Date.parse(tour.end_date!) + DAY_MS < Date.now()) {
    throw new AppError(400, "This tour's dates are already over");
  }
  await Budget.freezeFee(tour.id, tour.planned_participants!, db);
}

/** Check that the actor may move the tour to `next` now, and apply the side effects. */
export async function transition(
  actor: Actor,
  tour: TourRow,
  next: TourStatus,
  db: Db
): Promise<void> {
  if (tour.archived_at) throw new AppError(409, "This tour is archived");
  if (!TRANSITIONS[tour.status].includes(next)) {
    throw new AppError(409, `A ${tour.status} tour cannot be changed to ${next}`);
  }
  if ((next === "planned" || next === "cancelled") && actor.role !== "admin") {
    throw new AppError(403, "Only an admin can publish or cancel a tour");
  }
  if (next === "planned") await publish(tour, db);
  // One day of tolerance, because the guide may be ahead of UTC
  if (next === "ongoing" && Date.parse(tour.start_date!) - DAY_MS > Date.now()) {
    throw new AppError(409, `This tour starts on ${tour.start_date}`);
  }
}
