import express from "express";
import type { Request, Response } from "express";
import type { z } from "zod";
import { authenticateToken, authorizeRoles } from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { validate } from "../middleware/validation";

type Handler = (req: Request, res: Response) => Promise<void>;

/** Standard CRUD routes for something that belongs to a tour. */
export function tourResourceRouter(
  controller: Record<"list" | "getById" | "create" | "update" | "remove", Handler>,
  schemas: { create: z.ZodTypeAny; update: z.ZodTypeAny }
) {
  const router = express.Router();
  const staff = authorizeRoles("admin", "guide");
  router.use(authenticateToken);

  router.get("/", asyncHandler(controller.list));
  router.get("/:id", asyncHandler(controller.getById));
  router.post("/", staff, validate(schemas.create), asyncHandler(controller.create));
  router.put("/:id", staff, validate(schemas.update), asyncHandler(controller.update));
  router.delete("/:id", staff, asyncHandler(controller.remove));

  return router;
}
