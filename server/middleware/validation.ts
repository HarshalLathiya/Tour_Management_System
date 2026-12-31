import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

/**
 * Replaces the body with the parsed result: defaults are applied and unknown keys are dropped,
 * so handlers never see a field that is not in the schema.
 */
export const validate = (schema: z.ZodTypeAny) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error.issues[0]?.message ?? "Validation failed",
        details: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    req.body = result.data;
    next();
  };
};

// ─── Shared fields ───────────────────────────────────────────────────────────
const id = (label: string) => z.number().int().positive(`Invalid ${label}`);
const date = (label: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must be in YYYY-MM-DD format`)
    .refine((value) => {
      const parsed = new Date(`${value}T00:00:00Z`);
      return !isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
    }, `${label} is not a real date`);
const time = (label: string) =>
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, `${label} must be in HH:MM format`);
const title = z
  .string()
  .trim()
  .min(3, "Title must be at least 3 characters")
  .max(255, "Title must not exceed 255 characters");
const longText = (label: string, max = 5000) =>
  z.string().trim().max(max, `${label} must not exceed ${max} characters`);
const latitude = z.number().min(-90, "Invalid latitude").max(90, "Invalid latitude");
const longitude = z.number().min(-180, "Invalid longitude").max(180, "Invalid longitude");
const money = (label: string) =>
  z.number().finite().max(99999999.99, `${label} is too large`).multipleOf(0.01);
const headcount = (label: string) =>
  z.number().int().min(1, `${label} must be at least 1`).max(10000, `${label} is too large`);
const email = z.string().trim().toLowerCase().email("Invalid email format").max(255);
// bcrypt ignores everything after 72 bytes
const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must not exceed 72 characters");
const personName = z.string().trim().min(2, "Name must be at least 2 characters").max(100);

// ─── Auth & users ────────────────────────────────────────────────────────────
export const authSchemas = {
  register: z.object({ email, password, name: personName }),
  login: z.object({ email, password: z.string().min(1, "Password is required") }),
  refresh: z.object({ refreshToken: z.string().min(1, "Refresh token is required") }),
  forgotPassword: z.object({ email }),
  resetPassword: z.object({ token: z.string().length(64, "Invalid reset link"), password }),
  changePassword: z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: password,
  }),
  profile: z.object({
    name: personName.optional(),
    phone: z.string().trim().max(30).nullish(),
    emergency_contact_name: z.string().trim().max(255).nullish(),
    emergency_contact_phone: z.string().trim().max(30).nullish(),
    health_notes: longText("Health notes", 2000).nullish(),
  }),
};

export const userSchemas = {
  role: z.object({ role: z.enum(["admin", "guide", "tourist"]) }),
};

// ─── Tours ───────────────────────────────────────────────────────────────────
const tourFields = {
  name: z
    .string()
    .trim()
    .min(3, "Name must be at least 3 characters")
    .max(255, "Name must not exceed 255 characters"),
  description: longText("Description").nullish(),
  start_date: date("Start date").nullish(),
  end_date: date("End date").nullish(),
  starting_point: z.string().trim().max(255).nullish(),
  destination: z.string().trim().max(255).nullish(),
  content: longText("Rules", 10000).nullish(),
  planned_participants: headcount("Planned participants").nullish(),
  max_participants: headcount("Maximum participants").nullish(),
};

export const tourSchemas = {
  create: z.object(tourFields),
  update: z.object(tourFields).partial(),
  status: z.object({ status: z.enum(["planned", "ongoing", "completed", "cancelled"]) }),
  leader: z.object({ leader_id: id("leader ID") }),
  participant: z.object({ email }),
  checkpoint: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(255),
    description: longText("Description", 2000).nullish(),
    latitude,
    longitude,
    sequence_order: z.number().int().min(1).max(1000).optional(),
  }),
  report: z.object({
    report_date: date("Report date"),
    summary: longText("Summary").pipe(z.string().min(10, "Summary must be at least 10 characters")),
    issues: longText("Issues").nullish(),
  }),
};

// ─── Locations ───────────────────────────────────────────────────────────────
export const locationSchemas = {
  state: z.object({
    name: z.string().trim().min(2, "State name must be at least 2 characters").max(100),
    code: z.string().trim().max(10).optional(),
  }),
  city: z.object({
    name: z.string().trim().min(2, "City name must be at least 2 characters").max(100),
    state_id: id("state ID"),
  }),
  place: z.object({
    name: z.string().trim().min(2, "Place name must be at least 2 characters").max(255),
    city_id: id("city ID"),
    latitude: latitude.optional(),
    longitude: longitude.optional(),
    description: longText("Description", 2000).optional(),
    category: z
      .enum(["HISTORICAL", "NATURAL", "CULTURAL", "RELIGIOUS", "ENTERTAINMENT", "OTHER"])
      .optional(),
  }),
};

// ─── Itineraries ─────────────────────────────────────────────────────────────
const itineraryFields = {
  date: date("Date"),
  title,
  description: longText("Description").nullish(),
  start_time: time("Start time").nullish(),
  end_time: time("End time").nullish(),
};
const itineraryStatus = z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);

export const itinerarySchemas = {
  create: z.object({
    tour_id: id("tour ID"),
    ...itineraryFields,
    status: itineraryStatus.default("SCHEDULED"),
  }),
  update: z.object({ ...itineraryFields, status: itineraryStatus }).partial(),
};

// ─── Attendance ──────────────────────────────────────────────────────────────
const attendanceStatus = z.enum(["present", "absent", "late"]);

export const attendanceSchemas = {
  checkin: z.object({
    tour_id: id("tour ID"),
    checkpoint_id: id("checkpoint ID"),
    location_lat: latitude,
    location_lng: longitude,
    date: date("Date"),
  }),
  mark: z.object({
    user_id: id("user ID"),
    tour_id: id("tour ID"),
    checkpoint_id: id("checkpoint ID").nullish(),
    date: date("Date"),
    status: attendanceStatus,
  }),
  update: z.object({
    status: attendanceStatus,
    reason: longText("Reason", 1000).optional(),
  }),
};

// ─── Budgets & expenses ──────────────────────────────────────────────────────
const expenseFields = {
  amount: money("Amount").positive("Amount must be positive"),
  category: z.enum(["TRANSPORT", "ACCOMMODATION", "FOOD", "MISC"]),
  description: longText("Description").nullish(),
};

export const budgetSchemas = {
  save: z.object({
    total_amount: money("Total amount").positive("Total amount must be positive"),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter code")
      .default("USD"),
    description: longText("Description").nullish(),
  }),
};

export const expenseSchemas = {
  create: z.object({
    tour_id: id("tour ID"),
    ...expenseFields,
    category: expenseFields.category.default("MISC"),
  }),
  update: z.object(expenseFields).partial(),
};

// ─── Safety & incidents ──────────────────────────────────────────────────────
const protocolFields = {
  title,
  description: longText("Description").pipe(
    z.string().min(10, "Description must be at least 10 characters")
  ),
  severity: z.enum(["low", "medium", "high", "critical"]),
};

export const safetyProtocolSchemas = {
  create: z.object({
    tour_id: id("tour ID"),
    ...protocolFields,
    severity: protocolFields.severity.default("medium"),
  }),
  update: z.object(protocolFields).partial(),
};

const incidentSeverity = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
const incidentLocation = z.string().trim().max(255, "Location is too long").nullish();

export const incidentSchemas = {
  create: z.object({
    tour_id: id("tour ID"),
    title,
    description: longText("Description").pipe(z.string().min(1, "Description is required")),
    location: incidentLocation,
    severity: incidentSeverity.default("MEDIUM"),
  }),
  /** Only the tour is required: an emergency must never be rejected over missing details. */
  sos: z.object({
    tour_id: id("tour ID"),
    location: z.string().max(255).nullish().catch(null),
    description: z.string().max(5000).nullish().catch(null),
  }),
  health: z.object({
    tour_id: id("tour ID"),
    health_category: z.enum(["INJURY", "ILLNESS", "LOST", "EMERGENCY", "OTHER"]),
    description: longText("Description").pipe(z.string().min(1, "Description is required")),
    location: incidentLocation,
    severity: incidentSeverity.default("MEDIUM"),
  }),
  resolve: z.object({
    resolution_notes: longText("Resolution notes").pipe(
      z.string().min(3, "Resolution notes are required")
    ),
  }),
};

// ─── Announcements ───────────────────────────────────────────────────────────
const announcementFields = {
  title,
  content: longText("Content", 10000).pipe(
    z.string().min(5, "Content must be at least 5 characters")
  ),
};

export const announcementSchemas = {
  create: z.object({ tour_id: id("tour ID"), ...announcementFields }),
  update: z.object(announcementFields).partial(),
};
