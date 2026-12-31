import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authLimiter } from "./rateLimiter";

const app = express();
app.get("/login", authLimiter, (req, res) => {
  res.sendStatus(req.query.ok ? 200 : 401);
});

afterEach(() => vi.unstubAllEnvs());

describe("authLimiter", () => {
  it("blocks repeated failures but never counts successful requests", async () => {
    vi.stubEnv("NODE_ENV", "production");
    for (let i = 0; i < 15; i++) {
      expect((await request(app).get("/login?ok=1")).status).toBe(200);
    }
    for (let i = 0; i < 10; i++) {
      expect((await request(app).get("/login")).status).toBe(401);
    }
    expect((await request(app).get("/login")).status).toBe(429);
  });

  it("is off in tests", async () => {
    for (let i = 0; i < 12; i++) expect((await request(app).get("/login")).status).toBe(401);
  });
});
