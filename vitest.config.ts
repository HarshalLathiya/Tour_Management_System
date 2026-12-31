import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "jsdom",
    environmentMatchGlobs: [["server/**", "node"]],
    setupFiles: ["./tests/setup.ts"],
    globalSetup: ["./tests/globalSetup.ts"],
    env: {
      NODE_ENV: "test",
      // Tests never touch the development database
      POSTGRES_DB: process.env.TEST_POSTGRES_DB || "tour_management_test",
      JWT_SECRET: "test-only-access-secret-0123456789abcdef",
      JWT_REFRESH_SECRET: "test-only-refresh-secret-0123456789abcdef",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html", "lcov"],
      include: ["server/**/*.ts", "src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.*",
        "server/database/seed.ts",
        "server/database/migrate.ts",
        "src/components/planned/**",
        "src/types/**",
      ],
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
