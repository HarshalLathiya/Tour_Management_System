import pool from "../database/db";
import { AppError } from "../middleware/errorHandler";
import { Tour } from "../models/Tour.model";
import type { Actor, TourRow } from "../types";

/**
 * The access rule for the whole system:
 * admins see every tour, guides see tours they lead, tourists see published tours they joined.
 */
export function tourScope(actor: Actor, column: string, params: unknown[]): string {
  if (actor.role === "admin") return "TRUE";
  params.push(actor.id);
  const user = `$${params.length}`;
  if (actor.role === "guide") {
    return `${column} IN (SELECT id FROM tours WHERE assigned_leader_id = ${user})`;
  }
  return `${column} IN (
    SELECT tp.tour_id FROM tour_participants tp JOIN tours pt ON pt.id = tp.tour_id
    WHERE tp.user_id = ${user} AND tp.status = 'active' AND pt.status <> 'draft')`;
}

async function isMember(actor: Actor, tour: TourRow): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.role === "guide") return tour.assigned_leader_id === actor.id;
  if (tour.status === "draft") return false;
  const { rowCount } = await pool.query(
    "SELECT 1 FROM tour_participants WHERE tour_id = $1 AND user_id = $2 AND status = 'active'",
    [tour.id, actor.id]
  );
  return rowCount === 1;
}

/** Load a tour the actor belongs to. Others get 404, so they cannot probe which tours exist. */
export async function requireMember(actor: Actor, tourId: number): Promise<TourRow> {
  const tour = await Tour.getTourById(tourId);
  if (!tour || !(await isMember(actor, tour))) throw new AppError(404, "Tour not found");
  return tour;
}

/** Load a tour the actor runs: any admin, or its assigned guide. */
export async function requireManager(actor: Actor, tourId: number): Promise<TourRow> {
  const tour = await requireMember(actor, tourId);
  if (actor.role === "tourist") throw new AppError(403, "Insufficient permissions");
  return tour;
}

/** Finished tours are a historical record and must not change. */
export function requireOpen(tour: TourRow): void {
  if (tour.archived_at || tour.status === "completed" || tour.status === "cancelled") {
    throw new AppError(409, "This tour is closed and its records are locked");
  }
}

export async function requireOpenManager(actor: Actor, tourId: number): Promise<TourRow> {
  const tour = await requireManager(actor, tourId);
  requireOpen(tour);
  return tour;
}
