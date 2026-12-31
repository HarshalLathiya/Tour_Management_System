import express from "express";
import { userController } from "../controllers/user.controller";
import { authenticateToken, authorizeRoles } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { userSchemas, validate } from "../middleware/validation";

/** User administration. Admin only. */
const router = express.Router();
router.use(authenticateToken, authorizeRoles("admin"));

router.get("/", asyncHandler(userController.list));
router.put("/:id/role", validate(userSchemas.role), asyncHandler(userController.setRole));
router.post("/:id/reset-link", asyncHandler(userController.createResetLink));

export default router;
