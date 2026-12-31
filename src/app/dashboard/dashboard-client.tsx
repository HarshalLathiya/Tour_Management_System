"use client";

import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, MapPin, Plus, Users } from "lucide-react";
import { EmptyState, ErrorMessage, LoadingCard, PageHeader } from "@/components/features";
import { TourCard } from "@/components/tour/TourCard";
import { useApi } from "@/hooks/use-api";
import type { DashboardStats, SessionUser, Tour } from "@/types/api";

const ATTENTION_LIMIT = 6;

export function DashboardClient({ user }: { user: SessionUser }) {
  const stats = useApi<DashboardStats>("/dashboard/stats");
  const tours = useApi<Tour[]>("/tours");
  const error = stats.error ?? tours.error;

  if (error) return <ErrorMessage message={error} variant="card" />;
  if (!stats.data || !tours.data) return <LoadingCard />;

  const tourist = user.role === "tourist";
  const cards = [
    { label: "Running now", value: stats.data.ongoing, icon: MapPin },
    { label: "Upcoming", value: stats.data.upcoming, icon: CalendarClock },
    tourist
      ? { label: "Completed", value: stats.data.completed, icon: CheckCircle2 }
      : { label: "Participants", value: stats.data.participants, icon: Users },
    {
      label: tourist ? "My open reports" : "Open incidents",
      value: stats.data.open_incidents,
      icon: AlertTriangle,
    },
  ];
  const current = tours.data
    .filter((tour) => ["ongoing", "planned", "draft"].includes(tour.status))
    .slice(0, ATTENTION_LIMIT);

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description="What is happening across your tours"
        action={
          user.role === "admin" && (
            <Link href="/dashboard/tours/new" className="btn-primary">
              <Plus className="h-4 w-4" /> New Tour
            </Link>
          )
        }
      />
      {stats.data.open_incidents > 0 && !tourist && (
        <Link
          href="/dashboard/safety"
          className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm font-medium text-destructive hover:bg-destructive/10"
        >
          <AlertTriangle className="h-5 w-5" />
          {stats.data.open_incidents} open incident{stats.data.open_incidents > 1 && "s"} need
          {stats.data.open_incidents === 1 && "s"} attention
        </Link>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="stat-card">
            <Icon className="h-5 w-5 text-primary" />
            <span className="stat-value">{value}</span>
            <span className="stat-label">{label}</span>
          </div>
        ))}
      </div>
      <section>
        <h2 className="mb-4 text-lg font-semibold">Current and upcoming tours</h2>
        {current.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No current tours"
            description={
              tourist ? "Browse the open tours and join one." : "Tours assigned to you appear here."
            }
            action={
              tourist && (
                <Link href="/dashboard/tours" className="btn-primary">
                  Browse tours
                </Link>
              )
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {current.map((tour) => (
              <TourCard key={tour.id} tour={tour} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
