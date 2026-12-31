import express from "express";
import pool from "../database/db";
import { actorOf, authenticateToken } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { notificationService } from "../services/notification.service";
import { idParam } from "../utils/request";

const HEARTBEAT_MS = 25 * 1000;

const router = express.Router();
router.use(authenticateToken);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      "SELECT * FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 50",
      [actorOf(req).id]
    );
    res.json({ success: true, data: rows });
  })
);

/** Server-sent events. The heartbeat stops proxies from closing an idle connection. */
router.get("/stream", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(":connected\n\n");
  notificationService.connect(actorOf(req).id, res);
  const heartbeat = setInterval(() => res.write(":heartbeat\n\n"), HEARTBEAT_MS);
  res.on("close", () => clearInterval(heartbeat));
});

router.put(
  "/read-all",
  asyncHandler(async (req, res) => {
    await pool.query(
      "UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND read_at IS NULL",
      [actorOf(req).id]
    );
    res.json({ success: true });
  })
);

router.put(
  "/:id/read",
  asyncHandler(async (req, res) => {
    await pool.query(
      `UPDATE notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
       WHERE id = $1 AND user_id = $2`,
      [idParam(req), actorOf(req).id]
    );
    res.json({ success: true });
  })
);

export default router;
