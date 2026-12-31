import { beforeAll, describe, expect, it } from "vitest";
import { createTour, createUser, day, pool } from "../../tests/helpers";
import type { TestUser } from "../../tests/helpers";

let admin: TestUser, guide: TestUser, tourist: TestUser, outsider: TestUser;

beforeAll(async () => {
  [admin, guide, tourist, outsider] = await Promise.all([
    createUser("admin"),
    createUser("guide"),
    createUser("tourist"),
    createUser("tourist"),
  ]);
});

const at = (tour: { id: number; checkpointId: number }, lat = 18.922, lng = 72.8347) => ({
  tour_id: tour.id,
  checkpoint_id: tour.checkpointId,
  location_lat: lat,
  location_lng: lng,
  date: day(0),
});

describe("self check-in", () => {
  it("records the tourist once per checkpoint and day", async () => {
    const tour = await createTour("ongoing", guide, tourist);
    const res = await tourist.post("/attendance/checkin", at(tour));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ user_id: tourist.id, status: "present", date: day(0) });
    expect((await tourist.post("/attendance/checkin", at(tour))).status).toBe(409);
  });

  it("enforces the 500 m limit on the server, including at coordinate zero", async () => {
    const tour = await createTour("ongoing", guide, tourist);
    const far = await tourist.post("/attendance/checkin", at(tour, 18.93, 72.8347));
    expect(far.status).toBe(400);
    expect(far.body.error).toMatch(/\d+ m from Gate/);
    expect((await tourist.post("/attendance/checkin", at(tour, 0, 0))).status).toBe(400);
  });

  it("requires a running tour, membership, today's date and a checkpoint on that tour", async () => {
    const planned = await createTour("planned", guide, tourist);
    const running = await createTour("ongoing", guide, tourist);
    const checkIn = (user: TestUser, body: object) => user.post("/attendance/checkin", body);
    expect((await checkIn(tourist, at(planned))).status).toBe(409);
    expect((await checkIn(outsider, at(running))).status).toBe(404);
    expect((await checkIn(tourist, { ...at(running), date: day(-3) })).status).toBe(400);
    expect(
      (await checkIn(tourist, { ...at(running), checkpoint_id: planned.checkpointId })).status
    ).toBe(404);
  });
});

describe("marking attendance", () => {
  const mark = (tourId: number, status: string, user = tourist) =>
    guide.post("/attendance", { user_id: user.id, tour_id: tourId, date: day(0), status });

  it("records the participant, not the guide, and corrects instead of duplicating", async () => {
    const tour = await createTour("ongoing", guide, tourist);
    const first = await mark(tour.id, "absent");
    expect(first.body.data).toMatchObject({ user_id: tourist.id, verified_by: guide.id });
    const second = await mark(tour.id, "present");
    expect(second.body.data).toMatchObject({ id: first.body.data.id, status: "present" });
  });

  it("rejects people who are not on the tour, and tourists doing the marking", async () => {
    const tour = await createTour("ongoing", guide, tourist);
    expect((await mark(tour.id, "present", outsider)).status).toBe(400);
    const body = { user_id: tourist.id, tour_id: tour.id, date: day(0), status: "present" };
    expect((await tourist.post("/attendance", body)).status).toBe(403);
  });

  it("locks after 24 hours, with an audited admin override that needs a reason", async () => {
    const tour = await createTour("ongoing", guide, tourist);
    const { id } = (await mark(tour.id, "absent")).body.data;
    await pool.query("UPDATE attendance SET created_at = now() - interval '2 days' WHERE id = $1", [
      id,
    ]);
    expect((await mark(tour.id, "present")).status).toBe(409);
    expect((await guide.put(`/attendance/${id}`, { status: "present" })).status).toBe(409);
    expect((await admin.put(`/attendance/${id}`, { status: "present" })).status).toBe(400);
    const override = await admin.put(`/attendance/${id}`, {
      status: "present",
      reason: "Guide marked the wrong person",
    });
    expect(override.status).toBe(200);
    const { rows } = await pool.query(
      "SELECT action, user_id FROM audit_logs WHERE entity_type = 'attendance' AND entity_id = $1 ORDER BY id DESC LIMIT 1",
      [id]
    );
    expect(rows[0]).toEqual({ action: "OVERRIDE", user_id: admin.id });
    // The database itself still refuses edits that bypass the override
    await expect(
      pool.query("UPDATE attendance SET status = 'late' WHERE id = $1", [id])
    ).rejects.toThrow(/24 hours/);
  });

  it("shows tourists only their own records", async () => {
    const tour = await createTour("ongoing", guide, tourist);
    await pool.query("INSERT INTO tour_participants (tour_id, user_id) VALUES ($1, $2)", [
      tour.id,
      outsider.id,
    ]);
    await mark(tour.id, "present");
    await mark(tour.id, "late", outsider);
    const own = await tourist.get(`/attendance?tour_id=${tour.id}&user_id=${outsider.id}`);
    expect(own.body.data.map((row: { user_id: number }) => row.user_id)).toEqual([tourist.id]);
    expect((await guide.get(`/attendance?tour_id=${tour.id}`)).body.data).toHaveLength(2);
  });
});
