import express from "express";
import { expenseController } from "../controllers/budget.controller";
import { authenticateToken, authorizeRoles } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { expenseSchemas, validate } from "../middleware/validation";

/** Guides log expenses for their own tours. Tourists have no access. */
const router = express.Router();
router.use(authenticateToken, authorizeRoles("admin", "guide"));

router.get("/", asyncHandler(expenseController.list));
router.post("/", validate(expenseSchemas.create), asyncHandler(expenseController.create));
router.put("/:id", validate(expenseSchemas.update), asyncHandler(expenseController.update));
router.delete("/:id", asyncHandler(expenseController.remove));

export default router;
