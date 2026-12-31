import type { Request } from "express";
import pool from "../database/db";
import type { Db } from "../database/db";
import { actorOf } from "../middleware/auth";

interface AuditEntry {
  action: string;
  entity: string;
  entityId: number;
  before?: unknown;
  after?: unknown;
}

/** Record who changed what. Pass the transaction client to commit it together with the change. */
export async function audit(req: Request, entry: AuditEntry, db: Db = pool): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs
       (user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      actorOf(req).id,
      entry.action,
      entry.entity,
      entry.entityId,
      entry.before ? JSON.stringify(entry.before) : null,
      entry.after ? JSON.stringify(entry.after) : null,
      req.ip ?? null,
      req.get("user-agent")?.slice(0, 500) ?? null,
    ]
  );
}
