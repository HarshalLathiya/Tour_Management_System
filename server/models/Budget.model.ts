import pool from "../database/db";
import type { Db } from "../database/db";
import { BaseModel } from "./BaseModel";

export interface BudgetRow {
  id: number;
  tour_id: number;
  total_amount: string;
  spent_amount: string;
  per_participant_fee: string;
  currency: string;
  description: string | null;
}

export interface ExpenseRow {
  id: number;
  tour_id: number;
  amount: string;
  category: string;
  description: string | null;
}

class BudgetModel extends BaseModel<BudgetRow> {
  constructor() {
    super("budgets");
  }

  async findByTour(tourId: number, db: Db = pool): Promise<BudgetRow | null> {
    const { rows } = await db.query<BudgetRow>("SELECT * FROM budgets WHERE tour_id = $1", [
      tourId,
    ]);
    return rows[0] ?? null;
  }

  async save(
    tourId: number,
    data: { total_amount: number; currency: string; description?: string | null },
    db: Db
  ): Promise<BudgetRow> {
    const { rows } = await db.query<BudgetRow>(
      `INSERT INTO budgets (tour_id, total_amount, currency, description) VALUES ($1, $2, $3, $4)
       ON CONFLICT (tour_id) DO UPDATE SET total_amount = $2, currency = $3, description = $4
       RETURNING *`,
      [tourId, data.total_amount, data.currency, data.description ?? null]
    );
    return rows[0];
  }

  /** Fix the fee at publish time, so it does not move as people join. */
  async freezeFee(tourId: number, headcount: number, db: Db): Promise<void> {
    await db.query(
      `WITH fee AS (
         UPDATE budgets SET per_participant_fee = ROUND(total_amount / $2::int, 2)
         WHERE tour_id = $1 RETURNING per_participant_fee)
       UPDATE tours SET price = (SELECT per_participant_fee FROM fee) WHERE id = $1`,
      [tourId, headcount]
    );
  }

  /** Recompute from the expenses, so the total cannot drift from the records behind it. */
  async syncSpent(tourId: number, db: Db): Promise<void> {
    // Take the lock in its own statement, so the sum below sees expenses committed while waiting
    await db.query("SELECT id FROM budgets WHERE tour_id = $1 FOR UPDATE", [tourId]);
    await db.query(
      `UPDATE budgets SET spent_amount =
         (SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE tour_id = $1)
       WHERE tour_id = $1`,
      [tourId]
    );
  }
}

export const Budget = new BudgetModel();
export const Expense = new BaseModel<ExpenseRow>("expenses");
