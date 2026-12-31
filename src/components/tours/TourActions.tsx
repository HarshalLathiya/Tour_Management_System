"use client";

import { useRouter } from "next/navigation";
import { ConfirmButton } from "@/components/shared";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { Tour, TourStatus } from "@/types";

/** The buttons that move a tour through its life. The server checks every step again. */
export function TourActions({ tour, onChange }: { tour: Tour; onChange: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const admin = user?.role === "admin";
  const { status } = tour;
  const move = (next: TourStatus) => async () => {
    await api.post(`/tours/${tour.id}/status`, { status: next });
    onChange();
  };

  if (user?.role === "tourist") {
    if (status !== "planned") return null;
    return tour.is_member ? (
      <ConfirmButton
        title="Leave this tour?"
        description="Your place becomes free for someone else."
        confirmLabel="Leave tour"
        destructive
        success="You left the tour"
        onConfirm={async () => {
          await api.post(`/tours/${tour.id}/leave`);
          onChange();
        }}
      >
        Leave tour
      </ConfirmButton>
    ) : (
      <ConfirmButton
        title={`Join ${tour.name}?`}
        description={
          tour.price
            ? `The fee is ${formatCurrency(tour.price)}, arranged with the organizer.`
            : "You will be added to the participant list."
        }
        confirmLabel="Join tour"
        className="btn-primary"
        success="You joined the tour"
        onConfirm={async () => {
          await api.post(`/tours/${tour.id}/join`);
          onChange();
        }}
      >
        Join tour
      </ConfirmButton>
    );
  }

  if (tour.archived_at) return <span className="badge-secondary">Archived</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {admin && status === "draft" && (
        <>
          <ConfirmButton
            title="Publish this tour?"
            description="Tourists will be able to see and join it. The fee per person is fixed now."
            confirmLabel="Publish"
            className="btn-primary"
            success="Tour published"
            onConfirm={move("planned")}
          >
            Publish
          </ConfirmButton>
          <ConfirmButton
            title="Delete this draft?"
            description="The draft and its plan are removed for good."
            confirmLabel="Delete draft"
            destructive
            success="Draft deleted"
            onConfirm={async () => {
              await api.delete(`/tours/${tour.id}`);
              router.push("/dashboard/tours");
            }}
          >
            Delete
          </ConfirmButton>
        </>
      )}
      {status === "planned" && (
        <ConfirmButton
          title="Start the tour?"
          description="Check-in opens for participants, and joining closes."
          confirmLabel="Start tour"
          className="btn-primary"
          success="Tour started"
          onConfirm={move("ongoing")}
        >
          Start tour
        </ConfirmButton>
      )}
      {status === "ongoing" && (
        <ConfirmButton
          title="Complete the tour?"
          description="Attendance, expenses and reports are locked. This cannot be reversed."
          confirmLabel="Complete tour"
          className="btn-primary"
          success="Tour completed"
          onConfirm={move("completed")}
        >
          Complete tour
        </ConfirmButton>
      )}
      {admin && (status === "planned" || status === "ongoing") && (
        <ConfirmButton
          title="Cancel this tour?"
          description="Its records are kept but locked. This cannot be reversed."
          confirmLabel="Cancel tour"
          destructive
          success="Tour cancelled"
          onConfirm={move("cancelled")}
        >
          Cancel tour
        </ConfirmButton>
      )}
      {admin && (status === "completed" || status === "cancelled") && (
        <ConfirmButton
          title="Archive this tour?"
          description="It leaves the main list. You can still find it under Archived."
          confirmLabel="Archive"
          success="Tour archived"
          onConfirm={async () => {
            await api.post(`/tours/${tour.id}/archive`);
            onChange();
          }}
        >
          Archive
        </ConfirmButton>
      )}
    </div>
  );
}
