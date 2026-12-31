import request from "supertest";
import app from "../server";
import pool from "../server/database/db";
import { User } from "../server/models";
import { issueTokens } from "../server/services/token.service";
import type { TourStatus, UserRole } from "../server/types";

/** Helpers for the integration tests. They run against the real test database. */
let sequence = 0;
const unique = () => `${process.pid}-${Date.now()}-${sequence++}`;

export const day = (offset: number): string =>
  new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

export async function createUser(role: UserRole) {
  const user = await User.create({
    email: `${role}-${unique()}@example.com`,
    password_hash: "unused",
    name: `Test ${role}`,
    role,
  });
  const { token } = issueTokens(user);
  const send = (method: "get" | "post" | "put" | "delete") => (path: string, body?: object) =>
    request(app)[method](`/api${path}`).set("Authorization", `Bearer ${token}`).send(body);
  return {
    ...user,
    token,
    get: send("get"),
    post: send("post"),
    put: send("put"),
    delete: send("delete"),
  };
}

export type TestUser = Awaited<ReturnType<typeof createUser>>;

/** A tour in the given state with a guide, a budget, one participant and one checkpoint. */
export async function createTour(status: TourStatus, guide: TestUser, tourist?: TestUser) {
  const { rows } = await pool.query(
    `INSERT INTO tours (name, start_date, end_date, status, assigned_leader_id, planned_participants)
     VALUES ($1, $2, $3, $4, $5, 10) RETURNING id`,
    [`Tour ${unique()}`, day(-3), day(3), status, guide.id]
  );
  const id: number = rows[0].id;
  await pool.query("INSERT INTO budgets (tour_id, total_amount) VALUES ($1, 1000)", [id]);
  if (tourist) {
    await pool.query("INSERT INTO tour_participants (tour_id, user_id) VALUES ($1, $2)", [
      id,
      tourist.id,
    ]);
  }
  const route = await pool.query(
    "INSERT INTO routes (tour_id, name) VALUES ($1, 'Route') RETURNING id",
    [id]
  );
  const checkpoint = await pool.query(
    `INSERT INTO checkpoints (route_id, name, latitude, longitude, sequence_order)
     VALUES ($1, 'Gate', 18.922, 72.8347, 1) RETURNING id`,
    [route.rows[0].id]
  );
  return { id, checkpointId: checkpoint.rows[0].id as number };
}

export { app, pool, request };
