import express from "express";
import { authController } from "../controllers/auth.controller";
import { authenticateToken } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { authLimiter, passwordResetLimiter } from "../middleware/rateLimiter";
import { authSchemas, validate } from "../middleware/validation";

const router = express.Router();

// Only endpoints that accept a password or token to guess are rate limited strictly.
router.post(
  "/register",
  authLimiter,
  validate(authSchemas.register),
  asyncHandler(authController.register)
);
router.post("/login", authLimiter, validate(authSchemas.login), asyncHandler(authController.login));
router.post("/refresh", validate(authSchemas.refresh), asyncHandler(authController.refresh));
router.post(
  "/forgot-password",
  passwordResetLimiter,
  validate(authSchemas.forgotPassword),
  asyncHandler(authController.forgotPassword)
);
router.post(
  "/reset-password",
  authLimiter,
  validate(authSchemas.resetPassword),
  asyncHandler(authController.resetPassword)
);

router.get("/profile", authenticateToken, asyncHandler(authController.getProfile));
router.put(
  "/profile",
  authenticateToken,
  validate(authSchemas.profile),
  asyncHandler(authController.updateProfile)
);
router.put(
  "/change-password",
  authenticateToken,
  authLimiter,
  validate(authSchemas.changePassword),
  asyncHandler(authController.changePassword)
);

export default router;
