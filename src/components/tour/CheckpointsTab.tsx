"use client";

import { useState } from "react";
import { ExternalLink, Locate, MapPin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
import type { Checkpoint, Place } from "@/types/api";
import type { TourTabProps } from "./TourOverview";

const EMPTY = { name: "", description: "", latitude: "", longitude: "" };

function CheckpointForm({ tourId, onSaved }: { tourId: number; onSaved: () => void }) {
  const places = useApi<Place[]>("/locations/places");
  const { busy, run } = useAction();
  const [form, setForm] = useState(EMPTY);
  const bind = (field: keyof typeof EMPTY) => ({
    className: "input",
    value: form[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setForm((previous) => ({ ...previous, [field]: value }));
    },
  });

  const useMyPosition = () =>
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) =>
        setForm((previous) => ({
          ...previous,
          latitude: coords.latitude.toFixed(6),
          longitude: coords.longitude.toFixed(6),
        })),
      () => toast.error("Your browser did not share your location"),
      { enableHighAccuracy: true, timeout: 10000 }
    );

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const saved = await run(
          () =>
            api.post(`/tours/${tourId}/checkpoints`, {
              name: form.name,
              description: form.description || null,
              latitude: Number(form.latitude),
              longitude: Number(form.longitude),
            }),
          "Checkpoint added"
        );
        if (saved) onSaved();
      }}
    >
      {!!places.data?.length && (
        <Field label="Copy from a saved place">
          <select
            className="input"
            defaultValue=""
            onChange={(event) => {
              const place = places.data?.find(({ id }) => id === Number(event.target.value));
              if (place) {
                setForm({
                  name: place.name,
                  description: "",
                  latitude: place.latitude ?? "",
                  longitude: place.longitude ?? "",
                });
              }
            }}
          >
            <option value="">Choose a place</option>
            {places.data.map((place) => (
              <option key={place.id} value={place.id}>
                {[place.name, place.city_name].filter(Boolean).join(", ")}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Name" required>
        <input {...bind("name")} minLength={2} maxLength={255} />
      </Field>
      <Field label="Instructions">
        <input {...bind("description")} maxLength={2000} placeholder="Meet at the main gate" />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Latitude" required>
          <input {...bind("latitude")} type="number" step="any" min={-90} max={90} />
        </Field>
        <Field label="Longitude" required>
          <input {...bind("longitude")} type="number" step="any" min={-180} max={180} />
        </Field>
      </div>
      <button type="button" className="btn-outline" onClick={useMyPosition}>
        <Locate className="h-4 w-4" /> Use my position
      </button>
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        Add checkpoint
      </button>
    </form>
  );
}

export function CheckpointsTab({ tour, canManage }: TourTabProps) {
  const { data, error, reload } = useApi<Checkpoint[]>(`/tours/${tour.id}/checkpoints`);
  const [adding, setAdding] = useState(false);

  if (error) return <ErrorMessage message={error} variant="card" />;
  if (!data) return <LoadingCard />;
  return (
    <div className="space-y-4">
      {canManage && (
        <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> Add checkpoint
        </button>
      )}
      {data.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No checkpoints yet"
          description="Participants check in at checkpoints, within 500 m of each one."
        />
      ) : (
        <ol className="card divide-y divide-border">
          {data.map((checkpoint, index) => (
            <li key={checkpoint.id} className="flex items-center gap-4 p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{checkpoint.name}</p>
                {checkpoint.description && (
                  <p className="text-sm text-muted-foreground">{checkpoint.description}</p>
                )}
              </div>
              <a
                className="btn-ghost p-2"
                aria-label={`Open ${checkpoint.name} in a map`}
                href={`https://www.openstreetmap.org/?mlat=${checkpoint.latitude}&mlon=${checkpoint.longitude}#map=16/${checkpoint.latitude}/${checkpoint.longitude}`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
              {canManage && (
                <ConfirmButton
                  label={`Remove ${checkpoint.name}`}
                  className="btn-ghost p-2"
                  title="Remove this checkpoint?"
                  description={checkpoint.name}
                  confirmLabel="Remove"
                  destructive
                  onConfirm={async () => {
                    await api.delete(`/tours/${tour.id}/checkpoints/${checkpoint.id}`);
                    void reload();
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </ConfirmButton>
              )}
            </li>
          ))}
        </ol>
      )}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add checkpoint">
        <CheckpointForm
          tourId={tour.id}
          onSaved={() => {
            setAdding(false);
            void reload();
          }}
        />
      </Modal>
    </div>
  );
}
