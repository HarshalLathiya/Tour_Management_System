import { withTransaction } from "../database/db";
import { notificationService } from "./notification.service";

const CHECK_INTERVAL_MS = 30 * 1000;
const escalateAfterMinutes = () => Number(process.env.SOS_ESCALATION_MINUTES) || 5;

/** Alert every admin and guide about emergencies nobody has responded to. Each escalates once. */
export async function escalateStaleIncidents(): Promise<number> {
  const incidents = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `UPDATE incidents SET escalated_at = CURRENT_TIMESTAMP
       WHERE status = 'OPEN' AND escalated_at IS NULL
         AND (incident_type = 'SOS' OR severity = 'CRITICAL')
         AND created_at < CURRENT_TIMESTAMP - make_interval(mins => $1)
       RETURNING id, title, location, tour_id`,
      [escalateAfterMinutes()]
    );
    for (const { id } of rows) {
      await db.query(
        `INSERT INTO incident_timeline (incident_id, action, note)
         VALUES ($1, 'ESCALATED', 'No response in time')`,
        [id]
      );
    }
    return rows;
  });

  if (incidents.length > 0) {
    const everyone = await notificationService.allStaffIds();
    for (const incident of incidents) {
      await notificationService.notify(everyone, {
        type: "SOS",
        title: "ESCALATED: no response yet",
        message: `${incident.title}${incident.location ? ` at ${incident.location}` : ""} is still waiting for a response.`,
        severity: "CRITICAL",
        tourId: incident.tour_id,
      });
    }
  }
  return incidents.length;
}

export function startEscalationTimer(): NodeJS.Timeout {
  return setInterval(() => {
    escalateStaleIncidents().catch((error) => console.error("Escalation check failed:", error));
  }, CHECK_INTERVAL_MS);
}
