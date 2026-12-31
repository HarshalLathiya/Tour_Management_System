import { BaseModel } from "./BaseModel";
import type { IncidentRow } from "../types";

interface TourOwned {
  id: number;
  tour_id: number;
  title: string;
}

export { BaseModel };
export { User } from "./User.model";
export { Tour } from "./Tour.model";
export { Participant } from "./Participant.model";
export { Budget, Expense } from "./Budget.model";
export const Announcement = new BaseModel<TourOwned>("announcements");
export const Itinerary = new BaseModel<TourOwned>("itineraries");
export const SafetyProtocol = new BaseModel<TourOwned>("safety_protocols");
export const Incident = new BaseModel<IncidentRow>("incidents");
