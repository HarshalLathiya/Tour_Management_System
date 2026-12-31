import express from "express";
import { dashboardController } from "../controllers/dashboard.controller";
import { authenticateToken } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";

const router = express.Router();
router.get("/stats", authenticateToken, asyncHandler(dashboardController.stats));

export default router;
