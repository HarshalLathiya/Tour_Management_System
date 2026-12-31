import { describe, expect, it, vi } from "vitest";
import { createUser, app, pool, request } from "../../tests/helpers";
import { createResetLink } from "../services/passwordReset.service";

const PASSWORD = "correct-horse";
const post = (path: string, body: object) => request(app).post(`/api/auth${path}`).send(body);
const newEmail = () => `auth-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

async function register() {
  const email = newEmail();
  const res = await post("/register", { email, password: PASSWORD, name: "New User" });
  return { email, res, ...res.body.data };
}

describe("registration", () => {
  it("always creates a tourist, even when another role is requested", async () => {
    const res = await post("/register", {
      email: newEmail(),
      password: PASSWORD,
      name: "Mallory",
      role: "admin",
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe("tourist");
    const { rows } = await pool.query("SELECT role FROM users WHERE id = $1", [
      res.body.data.user.id,
    ]);
    expect(rows[0].role).toBe("tourist");
  });

  it("treats emails as case-insensitive", async () => {
    const { email } = await register();
    const again = await post("/register", {
      email: email.toUpperCase(),
      password: PASSWORD,
      name: "Copy",
    });
    expect(again.status).toBe(409);
    expect((await post("/login", { email: email.toUpperCase(), password: PASSWORD })).status).toBe(
      200
    );
  });

  it.each([
    ["an invalid email", { email: "nope", password: PASSWORD, name: "Someone" }],
    ["a short password", { email: "a@example.com", password: "short", name: "Someone" }],
    ["a missing name", { email: "a@example.com", password: PASSWORD }],
  ])("rejects %s", async (_label, body) => {
    expect((await post("/register", body)).status).toBe(400);
  });
});

describe("login and sessions", () => {
  it("gives the same answer for an unknown email and a wrong password", async () => {
    const { email } = await register();
    const wrong = await post("/login", { email, password: "wrong-password" });
    const unknown = await post("/login", { email: newEmail(), password: PASSWORD });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it("never returns the password hash", async () => {
    const { token, res } = await register();
    const profile = await request(app)
      .get("/api/auth/profile")
      .set("Authorization", `Bearer ${token}`);
    expect(profile.status).toBe(200);
    expect(JSON.stringify([res.body, profile.body])).not.toMatch(/password|\$2[aby]\$/);
  });

  it("answers 401 to missing and invalid tokens, so the client knows to refresh", async () => {
    expect((await request(app).get("/api/auth/profile")).status).toBe(401);
    const bad = await request(app).get("/api/auth/profile").set("Authorization", "Bearer x.y.z");
    expect(bad.status).toBe(401);
  });

  it("does not accept a refresh token as an access token", async () => {
    const { refreshToken } = await register();
    const res = await request(app)
      .get("/api/auth/profile")
      .set("Authorization", `Bearer ${refreshToken}`);
    expect(res.status).toBe(401);
  });

  it("refreshes a session and revokes it when the password changes", async () => {
    const { token, refreshToken } = await register();
    expect((await post("/refresh", { refreshToken })).status).toBe(200);

    const change = (body: object) =>
      request(app)
        .put("/api/auth/change-password")
        .set("Authorization", `Bearer ${token}`)
        .send(body);
    expect((await change({ currentPassword: PASSWORD, newPassword: "1" })).status).toBe(400);
    expect((await change({ currentPassword: "wrong", newPassword: "new-password" })).status).toBe(
      400
    );
    expect((await change({ currentPassword: PASSWORD, newPassword: "new-password" })).status).toBe(
      200
    );
    expect((await post("/refresh", { refreshToken })).status).toBe(401);
    expect((await change({ currentPassword: "new-password", newPassword: PASSWORD })).status).toBe(
      401
    );
  });
});

describe("password reset", () => {
  it("does not reveal whether an account exists or print links outside development", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { email } = await register();
    const known = await post("/forgot-password", { email });
    const unknown = await post("/forgot-password", { email: newEmail() });
    expect(known.body).toEqual(unknown.body);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("works once and then expires", async () => {
    const { email, user } = await register();
    const token = new URL(await createResetLink(user.id)).searchParams.get("token");
    expect((await post("/reset-password", { token, password: "brand-new-pass" })).status).toBe(200);
    expect((await post("/reset-password", { token, password: "other-password" })).status).toBe(400);
    expect((await post("/login", { email, password: "brand-new-pass" })).status).toBe(200);
  });

  it("rejects an expired link", async () => {
    const { user } = await register();
    const token = new URL(await createResetLink(user.id)).searchParams.get("token");
    await pool.query(
      "UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute' WHERE user_id = $1",
      [user.id]
    );
    expect((await post("/reset-password", { token, password: "brand-new-pass" })).status).toBe(400);
  });
});

describe("user administration", () => {
  it("is closed to everyone but admins", async () => {
    for (const role of ["guide", "tourist"] as const) {
      const user = await createUser(role);
      expect((await user.get("/users")).status).toBe(403);
      expect((await user.put(`/users/${user.id}/role`, { role: "admin" })).status).toBe(403);
    }
  });

  it("applies a role change to existing sessions immediately", async () => {
    const [admin, tourist] = [await createUser("admin"), await createUser("tourist")];
    expect((await tourist.get("/expenses")).status).toBe(403);
    expect((await admin.put(`/users/${tourist.id}/role`, { role: "guide" })).status).toBe(200);
    expect((await tourist.get("/expenses")).status).toBe(200);
  });
});
