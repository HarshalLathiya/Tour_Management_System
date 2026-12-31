"use client";

import { useState } from "react";
import { Trash2, UserPlus, Users } from "lucide-react";
import { ConfirmButton, EmptyState, ErrorMessage, LoadingCard } from "@/components/features";
import { useAuth } from "@/context/AuthContext";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import type { Participant } from "@/types/api";
import type { TourTabProps } from "./TourOverview";

export function ParticipantsTab({ tour, canManage, onChange }: TourTabProps) {
  const { user } = useAuth();
  const { data, error, reload } = useApi<Participant[]>(`/tours/${tour.id}/participants`);
  const [email, setEmail] = useState("");
  const { busy, run } = useAction();
  const canEnrol = user?.role === "admin" && canManage;
  const refresh = () => {
    void reload();
    onChange();
  };

  if (error) return <ErrorMessage message={error} variant="card" />;
  if (!data) return <LoadingCard />;
  return (
    <div className="space-y-4">
      {canEnrol && (
        <form
          className="flex max-w-lg gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const added = await run(
              () => api.post(`/tours/${tour.id}/participants`, { email }),
              "Participant added"
            );
            if (added) {
              setEmail("");
              refresh();
            }
          }}
        >
          <input
            className="input"
            type="email"
            required
            aria-label="Email of a registered participant"
            placeholder="Email of a registered participant"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button type="submit" className="btn-primary" disabled={busy}>
            <UserPlus className="h-4 w-4" /> Add
          </button>
        </form>
      )}
      {data.length === 0 ? (
        <EmptyState icon={Users} title="Nobody has joined yet" />
      ) : (
        <ul className="card divide-y divide-border">
          {data.map((person) => (
            <li key={person.id} className="flex items-start gap-4 p-4">
              <div className="grid min-w-0 flex-1 gap-x-6 gap-y-1 sm:grid-cols-3">
                <div className="min-w-0">
                  <p className="font-medium">{person.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{person.email}</p>
                  {person.phone && <p className="text-sm">{person.phone}</p>}
                </div>
                <div className="text-sm">
                  <p className="text-muted-foreground">Emergency contact</p>
                  <p>
                    {[person.emergency_contact_name, person.emergency_contact_phone]
                      .filter(Boolean)
                      .join(", ") || "Not given"}
                  </p>
                </div>
                <div className="text-sm">
                  <p className="text-muted-foreground">Health notes</p>
                  <p>{person.health_notes || "None"}</p>
                </div>
              </div>
              {canEnrol && (
                <ConfirmButton
                  label={`Remove ${person.name}`}
                  className="btn-ghost p-2"
                  title={`Remove ${person.name}?`}
                  description="They lose access to this tour. Their past attendance is kept."
                  confirmLabel="Remove"
                  destructive
                  success="Participant removed"
                  onConfirm={async () => {
                    await api.delete(`/tours/${tour.id}/participants/${person.id}`);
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
    </div>
  );
}
