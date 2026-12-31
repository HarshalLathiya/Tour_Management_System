"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { ConfirmButton, Field, Modal } from "@/components/features";
import { useAuth } from "@/context/AuthContext";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { Budget, SessionUser, Tour, TourStatus } from "@/types/api";
import { tourDates } from "./TourCard";
import { TourForm } from "./TourForm";

export interface TourTabProps {
  tour: Tour;
  /** The viewer runs this tour and it is still open. */
  canManage: boolean;
  onChange: () => void;
}

function GuidePicker({ tour, onChange }: { tour: Tour; onChange: () => void }) {
  const guides = useApi<SessionUser[]>("/users?role=guide");
  const { busy, run } = useAction();
  return (
    <Field label="Guide">
      <select
        className="input"
        disabled={busy || !guides.data}
        value={tour.assigned_leader_id ?? ""}
        onChange={async (event) => {
          const leaderId = Number(event.target.value);
          await run(
            () =>
              leaderId
                ? api.put(`/tours/${tour.id}/assign-leader`, { leader_id: leaderId })
                : api.delete(`/tours/${tour.id}/assign-leader`),
            "Guide updated"
          );
          onChange();
        }}
      >
        {/* A published tour must keep a guide */}
        <option value="" disabled={tour.status !== "draft"}>
          Not assigned
        </option>
        {guides.data?.map((guide) => (
          <option key={guide.id} value={guide.id}>
            {guide.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

function BudgetEditor({
  tour,
  budget,
  onSaved,
}: {
  tour: Tour;
  budget: Budget | null;
  onSaved: () => void;
}) {
  const { busy, run } = useAction();
  const [amount, setAmount] = useState(budget ? String(Number(budget.total_amount)) : "");
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const saved = await run(
          () =>
            api.put(`/budgets/${tour.id}`, {
              total_amount: Number(amount),
              currency: budget?.currency ?? "USD",
              description: budget?.description,
            }),
          "Budget saved"
        );
        if (saved) onSaved();
      }}
    >
      <Field label={`Total budget (${budget?.currency ?? "USD"})`} className="flex-1" required>
        <input
          className="input"
          type="number"
          min={0.01}
          step={0.01}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </Field>
      <button type="submit" className="btn-outline" disabled={busy}>
        Save
      </button>
    </form>
  );
}

function PublishChecklist({ tour, hasBudget }: { tour: Tour; hasBudget: boolean }) {
  const steps = [
    { label: "Start and end dates", done: !!tour.start_date && !!tour.end_date },
    { label: "Planned participants", done: !!tour.planned_participants },
    { label: "Budget", done: hasBudget },
    { label: "Guide", done: !!tour.assigned_leader_id },
  ];
  return (
    <div className="card p-6">
      <h2 className="font-semibold">Before you publish</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Tourists cannot see this draft. Publishing opens it for joining and fixes the fee.
      </p>
      <ul className="space-y-2 text-sm">
        {steps.map(({ label, done }) => (
          <li key={label} className="flex items-center gap-2">
            {done ? (
              <CheckCircle2 className="h-4 w-4 text-success" />
            ) : (
              <Circle className="h-4 w-4 text-muted-foreground" />
            )}
            {label}
            <span className="sr-only">{done ? "(done)" : "(missing)"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The buttons that move a tour through its life. The server checks every step again. */
export function TourActions({ tour, onChange }: { tour: Tour; onChange: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const admin = user?.role === "admin";
  const { status } = tour;
  const move = (next: TourStatus) => async () => {
    await api.post(`/tours/${tour.id}/status`, { status: next });
    onChange();
  };

  if (user?.role === "tourist") {
    if (status !== "planned") return null;
    return tour.is_member ? (
      <ConfirmButton
        title="Leave this tour?"
        description="Your place becomes free for someone else."
        confirmLabel="Leave tour"
        destructive
        success="You left the tour"
        onConfirm={async () => {
          await api.post(`/tours/${tour.id}/leave`);
          onChange();
        }}
      >
        Leave tour
      </ConfirmButton>
    ) : (
      <ConfirmButton
        title={`Join ${tour.name}?`}
        description={
          tour.price
            ? `The fee is ${formatCurrency(tour.price)}, arranged with the organizer.`
            : "You will be added to the participant list."
        }
        confirmLabel="Join tour"
        className="btn-primary"
        success="You joined the tour"
        onConfirm={async () => {
          await api.post(`/tours/${tour.id}/join`);
          onChange();
        }}
      >
        Join tour
      </ConfirmButton>
    );
  }

  if (tour.archived_at) return <span className="badge-secondary">Archived</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {admin && status === "draft" && (
        <>
          <ConfirmButton
            title="Publish this tour?"
            description="Tourists will be able to see and join it. The fee per person is fixed now."
            confirmLabel="Publish"
            className="btn-primary"
            success="Tour published"
            onConfirm={move("planned")}
          >
            Publish
          </ConfirmButton>
          <ConfirmButton
            title="Delete this draft?"
            description="The draft and its plan are removed for good."
            confirmLabel="Delete draft"
            destructive
            success="Draft deleted"
            onConfirm={async () => {
              await api.delete(`/tours/${tour.id}`);
              router.push("/dashboard/tours");
            }}
          >
            Delete
          </ConfirmButton>
        </>
      )}
      {status === "planned" && (
        <ConfirmButton
          title="Start the tour?"
          description="Check-in opens for participants, and joining closes."
          confirmLabel="Start tour"
          className="btn-primary"
          success="Tour started"
          onConfirm={move("ongoing")}
        >
          Start tour
        </ConfirmButton>
      )}
      {status === "ongoing" && (
        <ConfirmButton
          title="Complete the tour?"
          description="Attendance, expenses and reports are locked. This cannot be reversed."
          confirmLabel="Complete tour"
          className="btn-primary"
          success="Tour completed"
          onConfirm={move("completed")}
        >
          Complete tour
        </ConfirmButton>
      )}
      {admin && (status === "planned" || status === "ongoing") && (
        <ConfirmButton
          title="Cancel this tour?"
          description="Its records are kept but locked. This cannot be reversed."
          confirmLabel="Cancel tour"
          destructive
          success="Tour cancelled"
          onConfirm={move("cancelled")}
        >
          Cancel tour
        </ConfirmButton>
      )}
      {admin && (status === "completed" || status === "cancelled") && (
        <ConfirmButton
          title="Archive this tour?"
          description="It leaves the main list. You can still find it under Archived."
          confirmLabel="Archive"
          success="Tour archived"
          onConfirm={async () => {
            await api.post(`/tours/${tour.id}/archive`);
            onChange();
          }}
        >
          Archive
        </ConfirmButton>
      )}
    </div>
  );
}

export function TourOverview({ tour, canManage, onChange }: TourTabProps) {
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const canEdit = user?.role === "admin" && canManage;
  // A tourist previewing a tour may not read its budget
  const budget = useApi<Budget | null>(tour.is_member === false ? null : `/budgets/${tour.id}`);

  const facts = [
    ["Dates", tourDates(tour)],
    ["Starting point", tour.starting_point ?? "Not set"],
    ["Destination", tour.destination ?? "Not set"],
    ["Guide", tour.leader_name ?? "Not assigned"],
    [
      "Participants",
      `${tour.participant_count}${tour.max_participants ? ` of ${tour.max_participants}` : ""}`,
    ],
    ["Fee per person", tour.price ? formatCurrency(tour.price) : "Set when published"],
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Details</h2>
            {canEdit && (
              <button type="button" className="btn-ghost" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {tour.description && <p className="mt-6 whitespace-pre-line">{tour.description}</p>}
        </section>
        {tour.content && (
          <section className="card p-6">
            <h2 className="mb-2 font-semibold">Rules</h2>
            <p className="whitespace-pre-line text-sm">{tour.content}</p>
          </section>
        )}
      </div>
      {canEdit && (
        <div className="space-y-6">
          {tour.status === "draft" && (
            <PublishChecklist tour={tour} hasBudget={Number(budget.data?.total_amount) > 0} />
          )}
          <section className="card space-y-5 p-6">
            <GuidePicker tour={tour} onChange={onChange} />
            {budget.data !== undefined && (
              <BudgetEditor tour={tour} budget={budget.data} onSaved={budget.reload} />
            )}
          </section>
        </div>
      )}
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit tour">
        <TourForm
          tour={tour}
          submitLabel="Save"
          success="Tour saved"
          onSubmit={async (input) => {
            await api.put(`/tours/${tour.id}`, input);
            setEditing(false);
            onChange();
          }}
        />
      </Modal>
    </div>
  );
}
