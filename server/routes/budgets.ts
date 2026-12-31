import express from "express";
import { budgetController } from "../controllers/budget.controller";
import { authenticateToken, authorizeRoles } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { budgetSchemas, validate } from "../middleware/validation";

/** A tour has exactly one budget, so it is addressed by tour. */
const router = express.Router();
router.use(authenticateToken);

router.get("/:tourId", asyncHandler(budgetController.getByTour));
router.put(
  "/:tourId",
  authorizeRoles("admin"),
  validate(budgetSchemas.save),
  asyncHandler(budgetController.save)
);

export default router;
