"use client";

import { useState } from "react";
import Link from "next/link";
import { MapPin, Plus } from "lucide-react";
import { EmptyState, ErrorMessage, LoadingCard, PageHeader } from "@/components/features";
import { TourCard } from "@/components/tour/TourCard";
import { useAuth } from "@/context/AuthContext";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Tour, TourStatus } from "@/types/api";

type Filter = "all" | TourStatus | "archived";

/** Published tours that a tourist can still join. */
function OpenTours({ onJoined }: { onJoined: () => void }) {
  const { data, error, reload } = useApi<Tour[]>("/tours/joinable");
  const { busy, run } = useAction();

  if (error) return <ErrorMessage message={error} variant="card" />;
  if (!data?.length) return null;
  return (
    <section>
      <h2 className="mb-4 text-lg font-semibold">Open for joining</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.map((tour) => (
          <TourCard
            key={tour.id}
            tour={tour}
            action={
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={async () => {
                  if (await run(() => api.post(`/tours/${tour.id}/join`), `Joined ${tour.name}`)) {
                    void reload();
                    onJoined();
                  }
                }}
              >
                Join
              </button>
            }
          />
        ))}
      </div>
    </section>
  );
}

export default function ToursPage() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>("all");
  const { data, error, reload } = useApi<Tour[]>(
    filter === "archived" ? "/tours?archived=true" : "/tours"
  );
  const filters: Filter[] = [
    "all",
    ...(user?.role === "tourist" ? [] : (["draft"] as const)),
    "planned",
    "ongoing",
    "completed",
    "cancelled",
    ...(user?.role === "admin" ? (["archived"] as const) : []),
  ];
  const tours = data?.filter(
    (tour) => filter === "all" || filter === "archived" || tour.status === filter
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={user?.role === "admin" ? "Tours" : "My Tours"}
        description={
          user?.role === "tourist" ? "Tours you joined, and tours you can join" : undefined
        }
        action={
          user?.role === "admin" && (
            <Link href="/dashboard/tours/new" className="btn-primary">
              <Plus className="h-4 w-4" /> New Tour
            </Link>
          )
        }
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter tours by status">
        {filters.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={filter === option}
            onClick={() => setFilter(option)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-medium capitalize",
              filter === option
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card hover:bg-muted"
            )}
          >
            {option}
          </button>
        ))}
      </div>
      {error && <ErrorMessage message={error} variant="card" />}
      {!tours && !error && <LoadingCard />}
      {tours?.length === 0 && <EmptyState icon={MapPin} title="No tours here" />}
      {tours && tours.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tours.map((tour) => (
            <TourCard key={tour.id} tour={tour} />
          ))}
        </div>
      )}
      {user?.role === "tourist" && <OpenTours onJoined={reload} />}
    </div>
  );
}
