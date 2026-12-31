import type { Request, Response } from "express";
import pool, { withTransaction } from "../database/db";
import { actorOf } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { Budget, Expense, Tour } from "../models";
import {
  requireMember,
  requireOpen,
  requireOpenManager,
  tourScope,
} from "../services/access.service";
import { audit } from "../services/audit.service";
import { idParam, idQuery } from "../utils/request";

export const budgetController = {
  /** Every member may see the budget; only admins may change it. */
  async getByTour(req: Request, res: Response): Promise<void> {
    const tour = await requireMember(actorOf(req), idParam(req, "tourId"));
    res.json({ success: true, data: await Budget.findByTour(tour.id) });
  },

  async save(req: Request, res: Response): Promise<void> {
    const tourId = idParam(req, "tourId");
    const tour = await Tour.getTourById(tourId);
    if (!tour) throw new AppError(404, "Tour not found");
    requireOpen(tour);
    const budget = await withTransaction(async (db) => {
      const before = await Budget.findByTour(tourId, db);
      const saved = await Budget.save(tourId, req.body, db);
      await Budget.syncSpent(tourId, db);
      await audit(
        req,
        { action: "SAVE", entity: "budget", entityId: saved.id, before, after: req.body },
        db
      );
      return Budget.findByTour(tourId, db);
    });
    res.json({ success: true, data: budget });
  },
};

const findExpense = async (req: Request) => {
  const expense = await Expense.findById(idParam(req));
  if (!expense) throw new AppError(404, "Expense not found");
  await requireOpenManager(actorOf(req), expense.tour_id);
  return expense;
};

/** An expense and the budget total always change in the same transaction. */
export const expenseController = {
  async list(req: Request, res: Response): Promise<void> {
    const params: unknown[] = [];
    const scope = tourScope(actorOf(req), "e.tour_id", params);
    params.push(idQuery(req, "tour_id") ?? null);
    const n = params.length;
    const { rows } = await pool.query(
      `SELECT e.*, u.name AS created_by_name FROM expenses e LEFT JOIN users u ON u.id = e.created_by
       WHERE ${scope} AND ($${n}::int IS NULL OR e.tour_id = $${n})
       ORDER BY e.created_at DESC, e.id DESC LIMIT 1000`,
      params
    );
    res.json({ success: true, data: rows });
  },

  async create(req: Request, res: Response): Promise<void> {
    const tour = await requireOpenManager(actorOf(req), req.body.tour_id);
    const expense = await withTransaction(async (db) => {
      const row = await Expense.create({ ...req.body, created_by: actorOf(req).id }, db);
      await Budget.syncSpent(tour.id, db);
      await audit(
        req,
        { action: "CREATE", entity: "expense", entityId: row.id, after: req.body },
        db
      );
      return row;
    });
    res.status(201).json({ success: true, data: expense });
  },

  async update(req: Request, res: Response): Promise<void> {
    const before = await findExpense(req);
    const expense = await withTransaction(async (db) => {
      const row = await Expense.updateById(before.id, req.body, db);
      await Budget.syncSpent(before.tour_id, db);
      await audit(
        req,
        { action: "UPDATE", entity: "expense", entityId: before.id, before, after: req.body },
        db
      );
      return row;
    });
    res.json({ success: true, data: expense });
  },

  async remove(req: Request, res: Response): Promise<void> {
    const before = await findExpense(req);
    await withTransaction(async (db) => {
      await Expense.deleteById(before.id, db);
      await Budget.syncSpent(before.tour_id, db);
      await audit(req, { action: "DELETE", entity: "expense", entityId: before.id, before }, db);
    });
    res.json({ success: true, message: "Expense deleted" });
  },
};
