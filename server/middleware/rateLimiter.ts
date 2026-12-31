import rateLimit from "express-rate-limit";

const WINDOW_MS = 15 * 60 * 1000;
const skip = () => process.env.NODE_ENV === "test";

/** Slows down password guessing. Successful requests do not count. */
export const authLimiter = rateLimit({
  skip,
  windowMs: WINDOW_MS,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many failed attempts. Please try again after 15 minutes.",
  },
});

/** Reset requests always succeed, so every one of them counts. */
export const passwordResetLimiter = rateLimit({
  skip,
  windowMs: WINDOW_MS,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Too many reset requests. Please try again later." },
});

/** Generous general limit: a group often shares one IP address on hotel or bus Wi-Fi. */
export const apiLimiter = rateLimit({
  skip,
  windowMs: WINDOW_MS,
  limit: Number(process.env.API_RATE_LIMIT_MAX) || 2000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Too many requests. Please try again later." },
});
