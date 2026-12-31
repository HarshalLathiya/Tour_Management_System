"use client";

import { useState } from "react";
import { Check, Users } from "lucide-react";
import {
  EmptyState,
  ErrorMessage,
  Field,
  LoadingCard,
  Modal,
  PageHeader,
  RequireRole,
} from "@/components/shared";
import { TourSelect, useTourSelection } from "@/components/tours/TourSelect";
import { useAuth } from "@/context/AuthContext";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, localToday } from "@/lib/utils";
import type { AttendanceRecord, AttendanceStatus, Checkpoint, Participant, Tour } from "@/types";

const STATUSES: AttendanceStatus[] = ["present", "late", "absent"];
const LOCK_AFTER_MS = 24 * 60 * 60 * 1000;
const ACTIVE: Record<AttendanceStatus, string> = {
  present: "bg-success text-white",
  late: "bg-warning text-white",
  absent: "bg-destructive text-white",
};

interface Override {
  record: AttendanceRecord;
  status: AttendanceStatus;
}

function Roster({ tour }: { tour: Tour }) {
  const { user } = useAuth();
  const [date, setDate] = useState(() => {
    const today = localToday();
    // Open a finished tour on its last day rather than on an empty one
    return tour.end_date && tour.end_date < today ? tour.end_date : today;
  });
  const [checkpointId, setCheckpointId] = useState<number | null>(null);
  const [override, setOverride] = useState<Override | null>(null);
  const [reason, setReason] = useState("");
  const { busy, run } = useAction();
  const people = useApi<Participant[]>(`/tours/${tour.id}/participants`);
  const checkpoints = useApi<Checkpoint[]>(`/tours/${tour.id}/checkpoints`);
  const records = useApi<AttendanceRecord[]>(
    date ? `/attendance?tour_id=${tour.id}&date=${date}` : null
  );

  const error = people.error ?? checkpoints.error ?? records.error;
  if (error) return <ErrorMessage message={error} variant="card" />;
  if (!people.data || !checkpoints.data) return <LoadingCard />;

  const shown = (records.data ?? []).filter((record) => record.checkpoint_id === checkpointId);
  const isLocked = (record?: AttendanceRecord) =>
    tour.status !== "ongoing" ||
    (!!record && Date.now() - Date.parse(record.created_at) > LOCK_AFTER_MS);
  // Include people who left the tour but have a record for this day
  const rows = [
    ...people.data.map(({ id, name }) => ({ id, name })),
    ...shown
      .filter((record) => !people.data?.some(({ id }) => id === record.user_id))
      .map((record) => ({ id: record.user_id, name: record.user_name })),
  ];

  const mark = async (userId: number, status: AttendanceStatus, record?: AttendanceRecord) => {
    if (record && isLocked(record)) {
      setReason("");
      setOverride({ record, status });
      return;
    }
    await run(() =>
      api.post("/attendance", {
        user_id: userId,
        tour_id: tour.id,
        checkpoint_id: checkpointId,
        date,
        status,
      })
    );
    void records.reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4">
        <Field label="Day" className="w-full sm:w-48">
          <input
            type="date"
            className="input"
            value={date}
            min={tour.start_date ?? undefined}
            max={tour.end_date ?? undefined}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
        <Field label="Checkpoint" className="w-full sm:w-64">
          <select
            className="input"
            value={checkpointId ?? ""}
            onChange={(event) => setCheckpointId(Number(event.target.value) || null)}
          >
            <option value="">General roll call</option>
            {checkpoints.data.map((checkpoint) => (
              <option key={checkpoint.id} value={checkpoint.id}>
                {checkpoint.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {tour.status === "planned" && (
        <p className="text-sm text-muted-foreground">Attendance opens when the tour starts.</p>
      )}
      {rows.length === 0 && <EmptyState icon={Users} title="No participants on this tour" />}
      <ul className="card divide-y divide-border empty:hidden">
        {rows.map((person) => {
          const record = shown.find(({ user_id }) => user_id === person.id);
          const locked = isLocked(record);
          const disabled = busy || !records.data || (locked && (!record || user?.role !== "admin"));
          return (
            <li key={person.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-40 flex-1">
                <p className="font-medium">{person.name}</p>
                <p className="text-sm text-muted-foreground">
                  {!record && "Not recorded"}
                  {record?.verified_by && `Verified by ${record.verified_by_name ?? "a guide"}`}
                  {record && !record.verified_by && "Checked in, waiting for verification"}
                  {record && locked && " (locked)"}
                </p>
              </div>
              {record && !record.verified_by && !locked && (
                <button
                  type="button"
                  className="btn-outline"
                  disabled={busy}
                  onClick={async () => {
                    await run(() => api.put(`/attendance/${record.id}/verify`));
                    void records.reload();
                  }}
                >
                  <Check className="h-4 w-4" /> Verify
                </button>
              )}
              <div
                role="group"
                aria-label={`Attendance of ${person.name}`}
                className="flex overflow-hidden rounded-lg border border-border"
              >
                {STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={record?.status === status}
                    disabled={disabled}
                    onClick={() => mark(person.id, status, record)}
                    className={cn(
                      "px-3 py-2 text-sm font-medium capitalize disabled:cursor-not-allowed",
                      record?.status === status
                        ? ACTIVE[status]
                        : "hover:bg-muted disabled:opacity-50"
                    )}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <Modal
        open={!!override}
        onClose={() => setOverride(null)}
        title="Change a locked record?"
        description={`${override?.record.user_name}: ${override?.record.status} to ${override?.status}. The change and your reason go into the audit log.`}
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!override) return;
            const { record, status } = override;
            const saved = await run(
              () => api.put(`/attendance/${record.id}`, { status, reason }),
              "Record corrected"
            );
            if (saved) {
              setOverride(null);
              void records.reload();
            }
          }}
        >
          <Field label="Reason" required>
            <textarea
              className="input h-20"
              minLength={5}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Correct record
          </button>
        </form>
      </Modal>
    </div>
  );
}

function AttendanceContent() {
  const { tours, tour, select, error, loading } = useTourSelection([
    "ongoing",
    "planned",
    "completed",
  ]);
  return (
    <div>
      <PageHeader
        title="Attendance"
        description="Mark the roll call and verify check-ins. Records lock after 24 hours."
        action={tour && <TourSelect tours={tours} value={tour.id} onChange={select} />}
      />
      {error && <ErrorMessage message={error} variant="card" />}
      {loading && <LoadingCard />}
      {!loading && !error && !tour && <EmptyState icon={Users} title="No tours to show" />}
      {tour && <Roster key={tour.id} tour={tour} />}
    </div>
  );
}

export default function AttendancePage() {
  return (
    <RequireRole roles={["admin", "guide"]}>
      <AttendanceContent />
    </RequireRole>
  );
}
