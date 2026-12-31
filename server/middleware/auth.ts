import type { Request, Response, NextFunction } from "express";
import type { Actor, AuthenticatedRequest, UserRole } from "../types";
import { User } from "../models/User.model";
import { verifyAccessToken } from "../services/token.service";

/**
 * Loads the user on every request, so role changes and revoked sessions take effect immediately
 * instead of when the token expires.
 */
export const authenticateToken = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ success: false, error: "Access token required" });

  const payload = verifyAccessToken(token);
  const user = payload && (await User.findById(payload.id));
  if (!user || user.token_version !== payload.tv) {
    return res.status(401).json({ success: false, error: "Invalid or expired token" });
  }

  req.user = { id: user.id, email: user.email, name: user.name, role: user.role };
  next();
};

export const authorizeRoles = (...roles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: "Authentication required" });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: "Insufficient permissions" });
    }
    next();
  };
};

/** The signed-in user. Only valid behind `authenticateToken`. */
export const actorOf = (req: Request): Actor => (req as AuthenticatedRequest).user!;
