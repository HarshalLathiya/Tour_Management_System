"use client";

import { useEffect, useState } from "react";
import { Clock, MapPin, ShieldCheck } from "lucide-react";
import { EmptyState, ErrorMessage, Field, LoadingCard, Modal } from "@/components/features";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/utils";
import type { Incident, Severity } from "@/types/api";

const POLL_MS = 30000;
const COORDINATES = /^-?\d+(\.\d+)?, -?\d+(\.\d+)?$/;
const SEVERITY: Record<Severity, string> = {
  LOW: "badge-secondary",
  MEDIUM: "badge-warning",
  HIGH: "badge-destructive",
  CRITICAL: "badge-destructive",
};
const STATUS = { OPEN: "Open", IN_PROGRESS: "In progress", RESOLVED: "Resolved" };

function Location({ value }: { value: string }) {
  if (!COORDINATES.test(value)) return <>{value}</>;
  const [lat, lng] = value.split(", ");
  return (
    <a
      className="font-medium text-primary hover:underline"
      href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
      target="_blank"
      rel="noreferrer"
    >
      Open {value} in a map
    </a>
  );
}

/** `version` changes when the page files a new report, which reloads the list. */
export function IncidentList({ tourId, version }: { tourId?: number; version: number }) {
  const { user } = useAuth();
  const { incidentSignal } = useNotifications();
  const { data, error, reload } = useApi<Incident[]>(
    `/incidents${tourId ? `?tour_id=${tourId}` : ""}`
  );
  const [resolving, setResolving] = useState<Incident | null>(null);
  const [notes, setNotes] = useState("");
  const { busy, run } = useAction();
  const staff = user?.role !== "tourist";

  // Polling covers status changes, and alerts missed while the live connection is down
  useEffect(() => {
    void reload();
    const timer = setInterval(reload, POLL_MS);
    return () => clearInterval(timer);
  }, [reload, version, incidentSignal]);

  if (error && !data) return <ErrorMessage message={error} variant="card" />;
  if (!data) return <LoadingCard />;
  if (data.length === 0) return <EmptyState icon={ShieldCheck} title="No incidents reported" />;

  return (
    <div className="space-y-4">
      {data.map((incident) => {
        const urgent = incident.incident_type === "SOS" && incident.status !== "RESOLVED";
        return (
          <article key={incident.id} className={cn("card p-5", urgent && "border-destructive")}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className={cn("font-semibold", urgent && "text-destructive")}>
                  {incident.title}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {incident.tour_name}, reported by {incident.reported_by_name ?? "someone"}
                </p>
              </div>
              <div className="flex gap-2">
                <span className={SEVERITY[incident.severity]}>
                  {incident.severity.toLowerCase()}
                </span>
                <span className="badge-secondary">{STATUS[incident.status]}</span>
              </div>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm">{incident.description}</p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Clock className="h-4 w-4" /> {formatDateTime(incident.created_at)}
              </span>
              {incident.location && (
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" /> <Location value={incident.location} />
                </span>
              )}
              {incident.responded_by_name && <span>Handled by {incident.responded_by_name}</span>}
              {incident.escalated_at && incident.status === "OPEN" && (
                <span className="font-medium text-destructive">Escalated: nobody responded</span>
              )}
            </div>
            {incident.resolution_notes && (
              <p className="mt-3 rounded-lg bg-success/10 p-3 text-sm">
                <strong>Resolution:</strong> {incident.resolution_notes}
              </p>
            )}
            {staff && incident.status !== "RESOLVED" && (
              <div className="mt-4 flex gap-2">
                {incident.status === "OPEN" && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy}
                    onClick={async () => {
                      await run(
                        () => api.put(`/incidents/${incident.id}/respond`),
                        "You are handling this incident"
                      );
                      void reload();
                    }}
                  >
                    Respond
                  </button>
                )}
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    setNotes("");
                    setResolving(incident);
                  }}
                >
                  Resolve
                </button>
              </div>
            )}
          </article>
        );
      })}
      <Modal
        open={!!resolving}
        onClose={() => setResolving(null)}
        title="Resolve incident"
        description={resolving?.title}
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const saved = await run(
              () => api.put(`/incidents/${resolving?.id}/resolve`, { resolution_notes: notes }),
              "Incident resolved"
            );
            if (saved) {
              setResolving(null);
              void reload();
            }
          }}
        >
          <Field label="What was done?" required>
            <textarea
              className="input h-24"
              minLength={3}
              maxLength={5000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Field>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Mark resolved
          </button>
        </form>
      </Modal>
    </div>
  );
}
