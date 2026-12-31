"use client";

import { useState } from "react";
import { Field, Modal } from "@/components/features";
import { useAction } from "@/hooks/use-api";
import { api } from "@/lib/api";
import type { Severity } from "@/types/api";

const HEALTH_CATEGORIES = ["INJURY", "ILLNESS", "LOST", "EMERGENCY", "OTHER"];
const SEVERITIES: Severity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const label = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();

interface ReportIncidentProps {
  tourId: number;
  onReported: () => void;
}

export function ReportIncident({ tourId, onReported }: ReportIncidentProps) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"health" | "general">("health");
  const { busy, run } = useAction();

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const details = {
      tour_id: tourId,
      description: form.get("description"),
      location: form.get("location") || null,
      severity: form.get("severity"),
    };
    const sent = await run(
      () =>
        kind === "health"
          ? api.post("/incidents/health", {
              ...details,
              health_category: form.get("health_category"),
            })
          : api.post("/incidents", { ...details, title: form.get("title") }),
      "Report sent"
    );
    if (sent) {
      setOpen(false);
      onReported();
    }
  };

  return (
    <>
      <button type="button" className="btn-outline" onClick={() => setOpen(true)}>
        Report a problem
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Report a problem"
        description="For emergencies use the SOS button instead."
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="Kind">
            <select
              className="input"
              value={kind}
              onChange={(event) => setKind(event.target.value as typeof kind)}
            >
              <option value="health">Health or missing person</option>
              <option value="general">Something else</option>
            </select>
          </Field>
          {kind === "health" ? (
            <Field label="Category">
              <select name="health_category" className="input">
                {HEALTH_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {label(category)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Title" required>
              <input name="title" className="input" minLength={3} maxLength={255} />
            </Field>
          )}
          <Field label="What happened?" required>
            <textarea name="description" className="input h-24" maxLength={5000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Where?">
              <input name="location" className="input" maxLength={255} />
            </Field>
            <Field label="Severity">
              <select name="severity" className="input" defaultValue="MEDIUM">
                {SEVERITIES.map((severity) => (
                  <option key={severity} value={severity}>
                    {label(severity)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Send report
          </button>
        </form>
      </Modal>
    </>
  );
}
