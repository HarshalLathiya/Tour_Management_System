import Link from "next/link";
import { Calendar, MapPin, User, Users } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Tour } from "@/types/api";

export const tourDates = ({ start_date, end_date }: Pick<Tour, "start_date" | "end_date">) =>
  start_date && end_date ? `${formatDate(start_date)} to ${formatDate(end_date)}` : "Dates not set";

export function TourCard({ tour, action }: { tour: Tour; action?: React.ReactNode }) {
  const places = tour.max_participants ? ` of ${tour.max_participants}` : "";
  return (
    <div className="card-hover flex flex-col p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <h3 className="font-bold">
          <Link href={`/dashboard/tours/${tour.id}`} className="hover:text-primary">
            {tour.name}
          </Link>
        </h3>
        <span className={`status-${tour.status} capitalize`}>{tour.status}</span>
      </div>
      <ul className="flex-1 space-y-2 text-sm text-muted-foreground">
        <li className="flex items-center gap-2">
          <Calendar className="h-4 w-4 shrink-0" /> {tourDates(tour)}
        </li>
        <li className="flex items-center gap-2">
          <MapPin className="h-4 w-4 shrink-0" /> {tour.destination || "Destination not set"}
        </li>
        <li className="flex items-center gap-2">
          <User className="h-4 w-4 shrink-0" /> {tour.leader_name || "No guide yet"}
        </li>
        <li className="flex items-center gap-2">
          <Users className="h-4 w-4 shrink-0" /> {tour.participant_count}
          {places} joined
        </li>
      </ul>
      <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
        <span className="font-semibold">{tour.price ? formatCurrency(tour.price) : ""}</span>
        {action ?? (
          <Link
            href={`/dashboard/tours/${tour.id}`}
            className="text-sm font-semibold text-primary hover:underline"
          >
            Open
          </Link>
        )}
      </div>
    </div>
  );
}
