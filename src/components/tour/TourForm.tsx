"use client";

import { useState } from "react";
import { Field } from "@/components/features";
import { useAction } from "@/hooks/use-api";
import type { Tour } from "@/types/api";

export type TourInput = Pick<
  Tour,
  | "name"
  | "description"
  | "start_date"
  | "end_date"
  | "starting_point"
  | "destination"
  | "content"
  | "planned_participants"
  | "max_participants"
>;

interface TourFormProps {
  tour?: Tour;
  submitLabel: string;
  success: string;
  onSubmit: (input: TourInput) => Promise<unknown>;
}

const text = (value: string) => value.trim() || null;
const count = (value: string) => (value ? Number(value) : null);

/** Used to create a tour and to edit one. The headcount sets the fee, so publishing locks it. */
export function TourForm({ tour, submitLabel, success, onSubmit }: TourFormProps) {
  const { busy, run } = useAction();
  const [form, setForm] = useState({
    name: tour?.name ?? "",
    description: tour?.description ?? "",
    start_date: tour?.start_date ?? "",
    end_date: tour?.end_date ?? "",
    starting_point: tour?.starting_point ?? "",
    destination: tour?.destination ?? "",
    content: tour?.content ?? "",
    planned_participants: String(tour?.planned_participants ?? ""),
    max_participants: String(tour?.max_participants ?? ""),
  });
  const bind = (field: keyof typeof form) => ({
    className: "input",
    value: form[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { value } = event.target;
      setForm((previous) => ({ ...previous, [field]: value }));
    },
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void run(
      () =>
        onSubmit({
          name: form.name,
          description: text(form.description),
          start_date: text(form.start_date),
          end_date: text(form.end_date),
          starting_point: text(form.starting_point),
          destination: text(form.destination),
          content: text(form.content),
          planned_participants: count(form.planned_participants),
          max_participants: count(form.max_participants),
        }),
      success
    );
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Tour name" required>
        <input {...bind("name")} minLength={3} maxLength={255} />
      </Field>
      <Field label="Description">
        <textarea {...bind("description")} className="input h-24" maxLength={5000} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Start date">
          <input {...bind("start_date")} type="date" />
        </Field>
        <Field label="End date">
          <input {...bind("end_date")} type="date" min={form.start_date || undefined} />
        </Field>
        <Field label="Starting point">
          <input {...bind("starting_point")} maxLength={255} />
        </Field>
        <Field label="Destination">
          <input {...bind("destination")} maxLength={255} />
        </Field>
        <Field label="Planned participants" hint="The fee is the budget divided by this number">
          <input
            {...bind("planned_participants")}
            type="number"
            min={1}
            max={10000}
            disabled={!!tour && tour.status !== "draft"}
          />
        </Field>
        <Field label="Maximum participants" hint="Leave empty for no limit">
          <input {...bind("max_participants")} type="number" min={1} max={10000} />
        </Field>
      </div>
      <Field label="Rules for participants">
        <textarea {...bind("content")} className="input h-24" maxLength={10000} />
      </Field>
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
