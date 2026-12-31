"use client";

import { useState } from "react";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import {
  ConfirmButton,
  EmptyState,
  ErrorMessage,
  Field,
  LoadingCard,
  Modal,
} from "@/components/features";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { ItineraryItem } from "@/types/api";
import type { TourTabProps } from "./TourOverview";

const clock = (time: string | null) => time?.slice(0, 5);

export function ItineraryTab({ tour, canManage }: TourTabProps) {
  const { data, error, reload } = useApi<ItineraryItem[]>(`/itineraries?tour_id=${tour.id}`);
  const [adding, setAdding] = useState(false);
  const { busy, run } = useAction();

  const add = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim() || null;
    const saved = await run(
      () =>
        api.post("/itineraries", {
          tour_id: tour.id,
          date: value("date"),
          title: value("title"),
          description: value("description"),
          start_time: value("start_time"),
          end_time: value("end_time"),
        }),
      "Activity added"
    );
    if (saved) {
      setAdding(false);
      void reload();
    }
  };

  if (error) return <ErrorMessage message={error} variant="card" />;
  if (!data) return <LoadingCard />;
  const days = Array.from(new Set(data.map((item) => item.date)));

  return (
    <div className="space-y-4">
      {canManage && (
        <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> Add activity
        </button>
      )}
      {days.length === 0 && <EmptyState icon={CalendarDays} title="No activities planned yet" />}
      {days.map((day) => (
        <section key={day} className="card p-6">
          <h3 className="mb-3 font-semibold">{formatDate(day)}</h3>
          <ul className="divide-y divide-border">
            {data
              .filter((item) => item.date === day)
              .map((item) => (
                <li key={item.id} className="flex items-start gap-4 py-3">
                  <span className="w-28 shrink-0 text-sm text-muted-foreground">
                    {[clock(item.start_time), clock(item.end_time)].filter(Boolean).join(" - ") ||
                      "Any time"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{item.title}</p>
                    {item.description && (
                      <p className="text-sm text-muted-foreground">{item.description}</p>
                    )}
                  </div>
                  {canManage && (
                    <ConfirmButton
                      label={`Remove ${item.title}`}
                      className="btn-ghost p-2"
                      title="Remove this activity?"
                      description={item.title}
                      confirmLabel="Remove"
                      destructive
                      onConfirm={async () => {
                        await api.delete(`/itineraries/${item.id}`);
                        void reload();
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </ConfirmButton>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add activity">
        <form onSubmit={add} className="space-y-4">
          <Field label="Title" required>
            <input name="title" className="input" minLength={3} maxLength={255} />
          </Field>
          <Field label="Date" required>
            <input
              name="date"
              type="date"
              className="input"
              defaultValue={tour.start_date ?? ""}
              min={tour.start_date ?? undefined}
              max={tour.end_date ?? undefined}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="From">
              <input name="start_time" type="time" className="input" />
            </Field>
            <Field label="Until">
              <input name="end_time" type="time" className="input" />
            </Field>
          </div>
          <Field label="Description">
            <textarea name="description" className="input h-20" maxLength={5000} />
          </Field>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Add activity
          </button>
        </form>
      </Modal>
    </div>
  );
}
