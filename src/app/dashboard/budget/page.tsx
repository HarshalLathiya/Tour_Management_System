"use client";

import { useState } from "react";
import { Plus, Trash2, Wallet } from "lucide-react";
import {
  ConfirmButton,
  EmptyState,
  ErrorMessage,
  Field,
  LoadingCard,
  Modal,
  PageHeader,
  RequireRole,
} from "@/components/shared";
import { TourSelect, useTourSelection } from "@/components/tours/TourSelect";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import type { Budget, Expense, Tour } from "@/types";

const CATEGORIES: Record<Expense["category"], string> = {
  TRANSPORT: "Transport",
  ACCOMMODATION: "Accommodation",
  FOOD: "Food",
  MISC: "Other",
};

function Finances({ tour }: { tour: Tour }) {
  const budget = useApi<Budget | null>(`/budgets/${tour.id}`);
  const expenses = useApi<Expense[]>(`/expenses?tour_id=${tour.id}`);
  const [adding, setAdding] = useState(false);
  const { busy, run } = useAction();
  const canEdit = !["completed", "cancelled"].includes(tour.status);
  const refresh = () => {
    void budget.reload();
    void expenses.reload();
  };

  const error = budget.error ?? expenses.error;
  if (error) return <ErrorMessage message={error} variant="card" />;
  if (budget.data === undefined || !expenses.data) return <LoadingCard />;

  const currency = budget.data?.currency ?? "USD";
  const total = Number(budget.data?.total_amount ?? 0);
  const spent = expenses.data.reduce((sum, { amount }) => sum + Number(amount), 0);
  const used = total ? Math.round((spent / total) * 100) : 0;

  const add = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const saved = await run(
      () =>
        api.post("/expenses", {
          tour_id: tour.id,
          amount: Number(form.get("amount")),
          category: form.get("category"),
          description: form.get("description") || null,
        }),
      "Expense added"
    );
    if (saved) {
      setAdding(false);
      refresh();
    }
  };

  return (
    <div className="space-y-6">
      <section className="card p-6">
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            ["Budget", total ? formatCurrency(total, currency) : "Not set"],
            ["Spent", formatCurrency(spent, currency)],
            ["Remaining", total ? formatCurrency(total - spent, currency) : "Not set"],
            ["Fee per person", tour.price ? formatCurrency(tour.price, currency) : "Not published"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        {total > 0 && (
          <>
            <div
              role="progressbar"
              aria-label="Budget used"
              aria-valuenow={Math.min(used, 100)}
              className="mt-6 h-2 overflow-hidden rounded-full bg-muted"
            >
              <div
                className={cn("h-full", used > 100 ? "bg-destructive" : "bg-primary")}
                style={{ width: `${Math.min(used, 100)}%` }}
              />
            </div>
            <p className={cn("mt-2 text-sm", used > 100 && "font-medium text-destructive")}>
              {used}% used{used > 100 && ". This tour is over budget."}
            </p>
          </>
        )}
      </section>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Expenses</h2>
        {canEdit && (
          <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> Add expense
          </button>
        )}
      </div>
      {expenses.data.length === 0 ? (
        <EmptyState icon={Wallet} title="No expenses recorded" />
      ) : (
        <ul className="card divide-y divide-border">
          {expenses.data.map((expense) => (
            <li key={expense.id} className="flex items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{expense.description || CATEGORIES[expense.category]}</p>
                <p className="text-sm text-muted-foreground">
                  {CATEGORIES[expense.category]}, {formatDateTime(expense.created_at)}
                  {expense.created_by_name && `, by ${expense.created_by_name}`}
                </p>
              </div>
              <span className="font-semibold">{formatCurrency(expense.amount, currency)}</span>
              {canEdit && (
                <ConfirmButton
                  label="Remove expense"
                  className="btn-ghost p-2"
                  title="Remove this expense?"
                  description={`${formatCurrency(expense.amount, currency)}. The removal is kept in the audit log.`}
                  confirmLabel="Remove"
                  destructive
                  onConfirm={async () => {
                    await api.delete(`/expenses/${expense.id}`);
                    refresh();
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </ConfirmButton>
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add expense">
        <form onSubmit={add} className="space-y-4">
          <Field label={`Amount (${currency})`} required>
            <input name="amount" type="number" min={0.01} step={0.01} className="input" />
          </Field>
          <Field label="Category">
            <select name="category" className="input">
              {Object.entries(CATEGORIES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="What was it for?">
            <input name="description" className="input" maxLength={5000} />
          </Field>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Add expense
          </button>
        </form>
      </Modal>
    </div>
  );
}

function BudgetContent() {
  const { tours, tour, select, error, loading } = useTourSelection();
  return (
    <div>
      <PageHeader
        title="Budget"
        description="What each tour costs against its plan"
        action={tour && <TourSelect tours={tours} value={tour.id} onChange={select} />}
      />
      {error && <ErrorMessage message={error} variant="card" />}
      {loading && <LoadingCard />}
      {!loading && !error && !tour && <EmptyState icon={Wallet} title="No tours to show" />}
      {tour && <Finances key={tour.id} tour={tour} />}
    </div>
  );
}

export default function BudgetPage() {
  return (
    <RequireRole roles={["admin", "guide"]}>
      <BudgetContent />
    </RequireRole>
  );
}
