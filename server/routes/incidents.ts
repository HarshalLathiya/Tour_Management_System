import express from "express";
import { incidentController } from "../controllers/incident.controller";
import { authenticateToken, authorizeRoles } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { incidentSchemas, validate } from "../middleware/validation";

/** Incidents only move forward (open, in progress, resolved) and are never edited or deleted. */
const router = express.Router();
router.use(authenticateToken);

const staff = authorizeRoles("admin", "guide");

router.get("/", asyncHandler(incidentController.list));
router.get("/:id", asyncHandler(incidentController.getById));
router.post("/sos", validate(incidentSchemas.sos), asyncHandler(incidentController.triggerSOS));
router.post(
  "/health",
  validate(incidentSchemas.health),
  asyncHandler(incidentController.reportHealth)
);
router.post("/", validate(incidentSchemas.create), asyncHandler(incidentController.create));
router.put("/:id/respond", staff, asyncHandler(incidentController.respond));
router.put(
  "/:id/resolve",
  staff,
  validate(incidentSchemas.resolve),
  asyncHandler(incidentController.resolve)
);

export default router;
