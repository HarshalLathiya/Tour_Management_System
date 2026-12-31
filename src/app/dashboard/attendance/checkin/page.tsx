"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, MapPin } from "lucide-react";
import {
  EmptyState,
  ErrorMessage,
  LoadingCard,
  PageHeader,
  RequireRole,
} from "@/components/shared";
import { TourSelect, useTourSelection } from "@/components/tours/TourSelect";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { followPosition } from "@/lib/position";
import type { Position } from "@/lib/position";
import { distanceMeters, localToday } from "@/lib/utils";
import type { AttendanceRecord, Checkpoint, Tour } from "@/types";

const CHECK_IN_RADIUS_M = 500;

/** Follows the device while the page is open. */
function usePosition() {
  const [position, setPosition] = useState<Position | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () =>
      followPosition((next) => {
        setPosition(next);
        setError(null);
      }, setError),
    []
  );
  return { position, error };
}

const readable = (meters: number) =>
  meters < 1000 ? `${Math.round(meters)} m away` : `${(meters / 1000).toFixed(1)} km away`;

function CheckpointList({ tour }: { tour: Tour }) {
  const today = localToday();
  const { position, error: positionError } = usePosition();
  const checkpoints = useApi<Checkpoint[]>(`/tours/${tour.id}/checkpoints`);
  const records = useApi<AttendanceRecord[]>(`/attendance?tour_id=${tour.id}&date=${today}`);
  const { busy, run } = useAction();

  const error = checkpoints.error ?? records.error;
  if (error) return <ErrorMessage message={error} variant="card" />;
  if (!checkpoints.data || !records.data) return <LoadingCard />;
  if (checkpoints.data.length === 0) {
    return (
      <EmptyState
        icon={MapPin}
        title="No checkpoints on this tour"
        description="Your guide marks attendance for this tour."
      />
    );
  }

  const checkIn = async (checkpoint: Checkpoint, from: Position) => {
    await run(
      () =>
        api.post("/attendance/checkin", {
          tour_id: tour.id,
          checkpoint_id: checkpoint.id,
          location_lat: from.latitude,
          location_lng: from.longitude,
          date: today,
        }),
      `Checked in at ${checkpoint.name}`
    );
    void records.reload();
  };

  return (
    <div className="space-y-4">
      {positionError && <ErrorMessage message={positionError} />}
      {!position && !positionError && (
        <p role="status" className="text-sm text-muted-foreground">
          Finding your location...
        </p>
      )}
      <ul className="card divide-y divide-border">
        {checkpoints.data.map((checkpoint) => {
          const record = records.data?.find(({ checkpoint_id }) => checkpoint_id === checkpoint.id);
          const distance =
            position &&
            distanceMeters(
              position.latitude,
              position.longitude,
              checkpoint.latitude,
              checkpoint.longitude
            );
          return (
            <li key={checkpoint.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-40 flex-1">
                <p className="font-medium">{checkpoint.name}</p>
                {checkpoint.description && <p className="text-sm">{checkpoint.description}</p>}
                {distance !== null && !record && (
                  <p className="text-sm text-muted-foreground">{readable(distance)}</p>
                )}
              </div>
              {record ? (
                <span className="flex items-center gap-2 text-sm font-medium capitalize text-success">
                  <CheckCircle2 className="h-5 w-5" />
                  {record.status}
                  {record.verified_by ? ", verified" : ""}
                </span>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy || distance === null || distance > CHECK_IN_RADIUS_M}
                  onClick={() => position && checkIn(checkpoint, position)}
                >
                  Check in
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CheckInContent() {
  const { tours, tour, select, error, loading } = useTourSelection(["ongoing"]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Check In"
        description={`Come within ${CHECK_IN_RADIUS_M} m of a checkpoint to check in`}
        action={
          tour && tours.length > 1 ? (
            <TourSelect tours={tours} value={tour.id} onChange={select} />
          ) : undefined
        }
      />
      {error && <ErrorMessage message={error} variant="card" />}
      {loading && <LoadingCard />}
      {!loading && !error && !tour && (
        <EmptyState
          icon={MapPin}
          title="No tour is running"
          description="Check-in opens when your guide starts the tour."
        />
      )}
      {tour && <CheckpointList key={tour.id} tour={tour} />}
    </div>
  );
}

export default function CheckInPage() {
  return (
    <RequireRole roles={["tourist"]}>
      <CheckInContent />
    </RequireRole>
  );
}
