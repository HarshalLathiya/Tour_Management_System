"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ErrorMessage, LoadingCard, PageHeader } from "@/components/shared";
import { CheckpointsTab } from "@/components/tours/CheckpointsTab";
import { ItineraryTab } from "@/components/tours/ItineraryTab";
import { ParticipantsTab } from "@/components/tours/ParticipantsTab";
import { ReportsTab } from "@/components/tours/ReportsTab";
import { TourActions } from "@/components/tours/TourActions";
import { TourOverview } from "@/components/tours/TourOverview";
import { useAuth } from "@/context/AuthContext";
import { useApi } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import type { Tour } from "@/types";

const TABS = [
  { id: "overview", label: "Overview", staffOnly: false, Panel: TourOverview },
  { id: "itinerary", label: "Itinerary", staffOnly: false, Panel: ItineraryTab },
  { id: "checkpoints", label: "Checkpoints", staffOnly: false, Panel: CheckpointsTab },
  { id: "participants", label: "Participants", staffOnly: true, Panel: ParticipantsTab },
  { id: "reports", label: "Reports", staffOnly: true, Panel: ReportsTab },
];

export default function TourPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { data: tour, error, reload } = useApi<Tour>(`/tours/${id}`);
  const [active, setActive] = useState("overview");

  if (error && !tour) {
    return (
      <>
        <PageHeader title="Tour" backLink="/dashboard/tours" backLabel="Tours" />
        <ErrorMessage message={error} variant="card" />
      </>
    );
  }
  if (!tour || !user) return <LoadingCard />;

  const staff = user.role !== "tourist";
  const canManage = staff && !tour.archived_at && !["completed", "cancelled"].includes(tour.status);
  // Someone previewing a tour sees the overview until they join
  const tabs = TABS.filter(
    (tab) => (staff || !tab.staffOnly) && (tour.is_member !== false || tab.id === "overview")
  );
  const { Panel, id: activeId } = tabs.find((tab) => tab.id === active) ?? tabs[0];

  return (
    <div>
      <PageHeader
        title={tour.name}
        backLink="/dashboard/tours"
        backLabel="Tours"
        action={<TourActions tour={tour} onChange={reload} />}
      />
      <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
        <span className={`status-${tour.status} capitalize`}>{tour.status}</span>
        {tour.status === "ongoing" && tour.is_member !== false && (
          <>
            <Link
              href={
                staff
                  ? `/dashboard/attendance?tour=${tour.id}`
                  : `/dashboard/attendance/checkin?tour=${tour.id}`
              }
              className="font-medium text-primary hover:underline"
            >
              {staff ? "Attendance" : "Check in"}
            </Link>
            <Link
              href={`/dashboard/safety?tour=${tour.id}`}
              className="font-medium text-primary hover:underline"
            >
              Safety
            </Link>
          </>
        )}
        {staff && (
          <Link
            href={`/dashboard/budget?tour=${tour.id}`}
            className="font-medium text-primary hover:underline"
          >
            Budget and expenses
          </Link>
        )}
      </div>
      <div
        role="tablist"
        aria-label="Tour sections"
        className="mb-6 flex gap-1 overflow-x-auto border-b border-border"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === activeId}
            onClick={() => setActive(tab.id)}
            className={cn(
              "whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium",
              tab.id === activeId
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        <Panel tour={tour} canManage={canManage} onChange={reload} />
      </div>
    </div>
  );
}
