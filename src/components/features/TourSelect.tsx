"use client";

import { useEffect, useState } from "react";
import { useApi } from "@/hooks/use-api";
import type { Tour, TourStatus } from "@/types/api";

/** The user's tours, with one selected. Running tours come first, so they are the default. */
export function useTourSelection(statuses?: TourStatus[]) {
  const { data, error, loading } = useApi<Tour[]>("/tours");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const tours = data?.filter((tour) => !statuses || statuses.includes(tour.status)) ?? [];

  // Links such as /dashboard/safety?tour=3 preselect a tour
  useEffect(() => {
    const requested = Number(new URLSearchParams(window.location.search).get("tour"));
    if (requested) setSelectedId(requested);
  }, []);

  const tour = tours.find((candidate) => candidate.id === selectedId) ?? tours[0] ?? null;
  return { tours, tour, select: setSelectedId, error, loading };
}

interface TourSelectProps {
  tours: Tour[];
  value: number | undefined;
  onChange: (id: number) => void;
}

export function TourSelect({ tours, value, onChange }: TourSelectProps) {
  return (
    <select
      aria-label="Tour"
      className="input w-full sm:w-64"
      value={value ?? ""}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {tours.map((tour) => (
        <option key={tour.id} value={tour.id}>
          {tour.name} ({tour.status})
        </option>
      ))}
    </select>
  );
}
