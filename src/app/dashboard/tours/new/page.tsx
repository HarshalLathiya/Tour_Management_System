"use client";

import { useRouter } from "next/navigation";
import { PageHeader, RequireRole } from "@/components/features";
import { TourForm } from "@/components/tour/TourForm";
import { api } from "@/lib/api";
import type { Tour } from "@/types/api";

export default function NewTourPage() {
  const router = useRouter();
  return (
    <RequireRole roles={["admin"]}>
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="New Tour"
          description="This creates a private draft. Next you add the budget, guide and route, then publish."
          backLink="/dashboard/tours"
          backLabel="Tours"
        />
        <div className="card p-6">
          <TourForm
            submitLabel="Create Draft"
            success="Draft created"
            onSubmit={async (input) => {
              const tour = await api.post<Tour>("/tours", input);
              router.push(`/dashboard/tours/${tour.id}`);
            }}
          />
        </div>
      </div>
    </RequireRole>
  );
}
