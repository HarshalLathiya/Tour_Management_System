import type { Request } from "express";

export type UserRole = "admin" | "guide" | "tourist";
export type TourStatus = "draft" | "planned" | "ongoing" | "completed" | "cancelled";
export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  name: string;
  role: UserRole;
  phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  health_notes: string | null;
  token_version: number;
  created_at: Date;
}

export type SafeUser = Omit<UserRow, "password_hash" | "token_version">;

/** NUMERIC columns arrive as strings so that money never loses precision. */
export interface TourRow {
  id: number;
  name: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  starting_point: string | null;
  destination: string | null;
  price: string | null;
  status: TourStatus;
  content: string | null;
  planned_participants: number | null;
  max_participants: number | null;
  assigned_leader_id: number | null;
  published_at: Date | null;
  archived_at: Date | null;
  created_by: number | null;
  created_at: Date;
  leader_name: string | null;
  leader_email: string | null;
  participant_count: number;
}

export interface IncidentRow {
  id: number;
  tour_id: number;
  reported_by: number | null;
  title: string;
  description: string;
  location: string | null;
  severity: Severity;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  incident_type: "SOS" | "HEALTH" | "GENERAL";
  health_category: string | null;
  created_at: Date;
}

export interface TokenPayload {
  id: number;
  /** Must match users.token_version, so bumping that column revokes every issued token. */
  tv: number;
}

export interface Actor {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: Actor;
}
