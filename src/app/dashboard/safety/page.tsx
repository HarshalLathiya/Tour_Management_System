"use client";

import { useState } from "react";
import { ErrorMessage, LoadingCard, PageHeader } from "@/components/shared";
import { TourSelect, useTourSelection } from "@/components/tours/TourSelect";
import { SOSButton } from "@/components/safety/SOSButton";
import { IncidentList } from "@/components/safety/IncidentList";
import { ProtocolList } from "@/components/safety/ProtocolList";
import { ReportIncident } from "@/components/safety/ReportIncident";
import { useAuth } from "@/context/AuthContext";

export default function SafetyPage() {
  const { user } = useAuth();
  const { tours, tour, select, error, loading } = useTourSelection([
    "ongoing",
    "planned",
    "completed",
  ]);
  const [version, setVersion] = useState(0);
  const [allTours, setAllTours] = useState(true);
  const refresh = () => setVersion((previous) => previous + 1);
  const open = tour?.status === "ongoing" || tour?.status === "planned";
  const staff = user?.role !== "tourist";

  return (
    <div>
      <PageHeader
        title="Safety & SOS"
        description="Report problems and follow what is being done about them"
        action={tour && <TourSelect tours={tours} value={tour.id} onChange={select} />}
      />
      {error && <ErrorMessage message={error} variant="card" />}
      {loading && <LoadingCard />}
      {!loading && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={allTours}
                  onChange={(event) => setAllTours(event.target.checked)}
                />
                Show incidents from all {staff ? "" : "my "}tours
              </label>
              {tour && open && (
                <div className="flex gap-2">
                  <ReportIncident tourId={tour.id} onReported={refresh} />
                  <SOSButton tourId={tour.id} onSent={refresh} />
                </div>
              )}
            </div>
            <IncidentList tourId={allTours ? undefined : tour?.id} version={version} />
          </section>
          {tour && <ProtocolList tourId={tour.id} canManage={staff && open} />}
        </div>
      )}
    </div>
  );
}
