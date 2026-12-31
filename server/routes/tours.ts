import express from "express";
import { checkpointController } from "../controllers/checkpoint.controller";
import { participantController } from "../controllers/participant.controller";
import { reportController } from "../controllers/report.controller";
import { tourController } from "../controllers/tour.controller";
import { authenticateToken, authorizeRoles } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { tourSchemas, validate } from "../middleware/validation";

/**
 * Role checks here are the coarse filter. Whether someone belongs to a particular tour
 * is decided in the controllers through access.service.
 */
const router = express.Router();
router.use(authenticateToken);

const admin = authorizeRoles("admin");
const staff = authorizeRoles("admin", "guide");
const tourist = authorizeRoles("tourist");

router.get("/", asyncHandler(tourController.list));
router.get("/joinable", tourist, asyncHandler(tourController.listJoinable));
router.get("/:id", asyncHandler(tourController.getById));
router.post("/", admin, validate(tourSchemas.create), asyncHandler(tourController.create));
router.put("/:id", admin, validate(tourSchemas.update), asyncHandler(tourController.update));
router.delete("/:id", admin, asyncHandler(tourController.remove));

// Lifecycle
router.post(
  "/:id/status",
  staff,
  validate(tourSchemas.status),
  asyncHandler(tourController.setStatus)
);
router.post("/:id/archive", admin, asyncHandler(tourController.archive));
router.get("/:id/summary", staff, asyncHandler(tourController.summary));

// Guide
router.put(
  "/:id/assign-leader",
  admin,
  validate(tourSchemas.leader),
  asyncHandler(tourController.assignLeader)
);
router.delete("/:id/assign-leader", admin, asyncHandler(tourController.unassignLeader));

// Participants
router.post("/:id/join", tourist, asyncHandler(participantController.join));
router.post("/:id/leave", tourist, asyncHandler(participantController.leave));
router.get("/:id/participants", staff, asyncHandler(participantController.list));
router.post(
  "/:id/participants",
  admin,
  validate(tourSchemas.participant),
  asyncHandler(participantController.add)
);
router.delete("/:id/participants/:userId", admin, asyncHandler(participantController.remove));

// Checkpoints
router.get("/:id/checkpoints", asyncHandler(checkpointController.list));
router.post(
  "/:id/checkpoints",
  staff,
  validate(tourSchemas.checkpoint),
  asyncHandler(checkpointController.create)
);
router.delete("/:id/checkpoints/:checkpointId", staff, asyncHandler(checkpointController.remove));

// Daily reports
router.get("/:id/reports", staff, asyncHandler(reportController.list));
router.post(
  "/:id/reports",
  staff,
  validate(tourSchemas.report),
  asyncHandler(reportController.save)
);

export default router;
