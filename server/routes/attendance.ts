import express from "express";
import { attendanceController } from "../controllers/attendance.controller";
import { authenticateToken, authorizeRoles } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { attendanceSchemas, validate } from "../middleware/validation";

const router = express.Router();
router.use(authenticateToken);

const staff = authorizeRoles("admin", "guide");

router.get("/", asyncHandler(attendanceController.list));
router.post(
  "/checkin",
  authorizeRoles("tourist"),
  validate(attendanceSchemas.checkin),
  asyncHandler(attendanceController.checkIn)
);
router.post("/", staff, validate(attendanceSchemas.mark), asyncHandler(attendanceController.mark));
router.put("/:id/verify", staff, asyncHandler(attendanceController.verify));
router.put(
  "/:id",
  staff,
  validate(attendanceSchemas.update),
  asyncHandler(attendanceController.update)
);

export default router;
