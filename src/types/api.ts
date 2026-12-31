/** Shapes returned by the API. Money arrives as a string so that it keeps its precision. */
export type UserRole = "admin" | "guide" | "tourist";
export type TourStatus = "draft" | "planned" | "ongoing" | "completed" | "cancelled";
export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type AttendanceStatus = "present" | "late" | "absent";

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

export interface Session {
  token: string;
  refreshToken: string;
  user: SessionUser;
}

export interface UserProfile extends SessionUser {
  phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  health_notes: string | null;
  created_at: string;
}

export interface Tour {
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
  archived_at: string | null;
  leader_name: string | null;
  leader_email: string | null;
  participant_count: number;
  /** Only on the detail endpoint: false when a tourist is previewing a tour. */
  is_member?: boolean;
}

export interface Participant {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  health_notes: string | null;
  joined_at: string;
}

export interface Checkpoint {
  id: number;
  name: string;
  description: string | null;
  latitude: number;
  longitude: number;
  sequence_order: number;
}

export interface Place {
  id: number;
  name: string;
  city_name: string;
  latitude: string | null;
  longitude: string | null;
}

export interface ItineraryItem {
  id: number;
  tour_id: number;
  date: string;
  title: string;
  description: string | null;
  start_time: string | null;
  end_time: string | null;
}

export interface AttendanceRecord {
  id: number;
  user_id: number;
  tour_id: number;
  checkpoint_id: number | null;
  date: string;
  status: AttendanceStatus;
  user_name: string;
  checkpoint_name: string | null;
  verified_by: number | null;
  verified_by_name: string | null;
  created_at: string;
}

export interface Budget {
  id: number;
  total_amount: string;
  spent_amount: string;
  per_participant_fee: string;
  currency: string;
  description: string | null;
}

export interface Expense {
  id: number;
  tour_id: number;
  amount: string;
  category: "TRANSPORT" | "ACCOMMODATION" | "FOOD" | "MISC";
  description: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface Incident {
  id: number;
  tour_id: number;
  tour_name: string;
  title: string;
  description: string;
  location: string | null;
  severity: Severity;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  incident_type: "SOS" | "HEALTH" | "GENERAL";
  reported_by_name: string | null;
  responded_by_name: string | null;
  resolution_notes: string | null;
  escalated_at: string | null;
  created_at: string;
}

export interface SafetyProtocol {
  id: number;
  title: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
}

export interface Announcement {
  id: number;
  title: string;
  content: string;
  created_at: string;
}

export interface DailyReport {
  id: number;
  report_date: string;
  summary: string;
  issues: string | null;
  author_name: string | null;
}

export interface TourSummary {
  attendance: { id: number; name: string; present: number; late: number; absent: number }[];
  expenses: { category: string; total: string }[];
  incidents: { total: number; resolved: number; sos: number };
  report_count: number;
}

export interface AppNotification {
  id: number;
  type: "SOS" | "HEALTH" | "INCIDENT" | "ANNOUNCEMENT" | "TOUR";
  title: string;
  message: string;
  severity: Severity;
  tour_id: number | null;
  read_at: string | null;
  created_at: string;
}

export interface AuditLog {
  id: number;
  action: string;
  entity_type: string;
  entity_id: number;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  user_name: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface DashboardStats {
  ongoing: number;
  upcoming: number;
  drafts: number;
  completed: number;
  participants: number;
  open_incidents: number;
}
