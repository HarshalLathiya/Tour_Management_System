/**
 * Application Configuration
 * Centralized configuration for all environment-dependent values
 */

export const config = {
  // API Configuration
  api: {
    // Accept the address with or without a trailing /api
    baseUrl: `${(process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/(api\/?)?$/, "")}/api`,
  },

  // Authentication
  auth: {
    tokenKey: "tms_token",
    refreshTokenKey: "tms_refresh_token",
    userKey: "tms_user",
    /** Tells the Next.js middleware that a session exists. It holds no credentials. */
    sessionCookie: "tms_session",
    sessionMaxAge: 7 * 24 * 60 * 60, // matches the refresh token lifetime
  },

  // App Info
  app: {
    name: "TourSync",
    description: "Global Tour Management System",
    version: "1.0.0",
  },
} as const;

// Type for the config
export type AppConfig = typeof config;
