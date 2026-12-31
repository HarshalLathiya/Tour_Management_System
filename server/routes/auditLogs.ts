import express from "express";
import pool from "../database/db";
import { authenticateToken, authorizeRoles } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { textQuery } from "../utils/request";

/** Read-only by design: entries are written by the server as actions happen. */
const router = express.Router();
router.use(authenticateToken, authorizeRoles("admin"));

const PAGE_SIZE = 50;

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const page = Math.min(Math.max(Number.parseInt(String(req.query.page), 10) || 1, 1), 100000);
    const search = textQuery(req, "search") ?? null;
    const { rows } = await pool.query(
      `SELECT l.*, u.name AS user_name, u.email AS user_email, COUNT(*) OVER()::int AS total
       FROM audit_logs l LEFT JOIN users u ON u.id = l.user_id
       WHERE $1::text IS NULL OR l.action ILIKE '%' || $1 || '%'
         OR l.entity_type ILIKE '%' || $1 || '%' OR u.name ILIKE '%' || $1 || '%'
       ORDER BY l.id DESC LIMIT $2 OFFSET $3`,
      [search, PAGE_SIZE, (page - 1) * PAGE_SIZE]
    );
    const total = rows[0]?.total ?? 0;
    res.json({
      success: true,
      data: { logs: rows, page, total_pages: Math.max(Math.ceil(total / PAGE_SIZE), 1) },
    });
  })
);

export default router;
