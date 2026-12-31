import { beforeAll, describe, expect, it } from "vitest";
import { createTour, createUser, day, pool } from "../../tests/helpers";
import type { TestUser } from "../../tests/helpers";

let admin: TestUser, guide: TestUser, otherGuide: TestUser, tourist: TestUser, outsider: TestUser;

beforeAll(async () => {
  [admin, guide, otherGuide, tourist, outsider] = await Promise.all([
    createUser("admin"),
    createUser("guide"),
    createUser("guide"),
    createUser("tourist"),
    createUser("tourist"),
  ]);
});

const newDraft = async (extra: object = {}) =>
  (
    await admin.post("/tours", {
      name: "Coastal Tour",
      start_date: day(5),
      end_date: day(8),
      planned_participants: 3,
      ...extra,
    })
  ).body.data;

describe("who can see a tour", () => {
  it("limits guides and tourists to their own tours", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    const ids = async (user: TestUser) =>
      (await user.get("/tours")).body.data.map((tour: { id: number }) => tour.id);
    expect(await ids(admin)).toContain(id);
    expect(await ids(guide)).toContain(id);
    expect(await ids(tourist)).toContain(id);
    expect(await ids(otherGuide)).not.toContain(id);
    expect(await ids(outsider)).not.toContain(id);
  });

  it("answers 404 to outsiders on the tour and everything under it", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    for (const path of [`/tours/${id}`, `/tours/${id}/checkpoints`, `/budgets/${id}`]) {
      expect((await outsider.get(path)).status).toBe(404);
      expect((await otherGuide.get(path)).status).toBe(404);
      expect((await tourist.get(path)).status).toBe(200);
    }
    expect((await otherGuide.get(`/tours/${id}/participants`)).status).toBe(404);
    expect((await tourist.get(`/tours/${id}/participants`)).status).toBe(403);
  });

  it("hides a draft from its participants", async () => {
    const { id } = await createTour("draft", guide, tourist);
    expect((await tourist.get(`/tours/${id}`)).status).toBe(404);
  });
});

describe("tour lifecycle", () => {
  it("runs from draft to archive and fixes the fee at publish", async () => {
    const tour = await newDraft();
    expect(tour).toMatchObject({ status: "draft", start_date: day(5), end_date: day(8) });

    const early = await admin.post(`/tours/${tour.id}/status`, { status: "planned" });
    expect(early.status).toBe(400);
    expect(early.body.error).toMatch(/guide, budget/);

    await admin.put(`/tours/${tour.id}/assign-leader`, { leader_id: guide.id });
    await admin.put(`/budgets/${tour.id}`, { total_amount: 1000 });
    const published = await admin.post(`/tours/${tour.id}/status`, { status: "planned" });
    expect(published.status).toBe(200);
    expect(published.body.data.price).toBe("333.33");

    const start = () => guide.post(`/tours/${tour.id}/status`, { status: "ongoing" });
    expect((await start()).status).toBe(409);
    await pool.query("UPDATE tours SET start_date = CURRENT_DATE WHERE id = $1", [tour.id]);
    expect((await start()).status).toBe(200);

    expect((await admin.post(`/tours/${tour.id}/archive`)).status).toBe(409);
    expect((await guide.post(`/tours/${tour.id}/status`, { status: "completed" })).status).toBe(
      200
    );
    expect((await admin.post(`/tours/${tour.id}/archive`)).status).toBe(200);
  });

  it("does not let a guide publish or cancel", async () => {
    const { id } = await createTour("ongoing", guide);
    expect((await guide.post(`/tours/${id}/status`, { status: "cancelled" })).status).toBe(403);
  });

  it("locks every record once the tour is closed", async () => {
    const { id } = await createTour("completed", guide, tourist);
    const attempts = await Promise.all([
      admin.put(`/tours/${id}`, { name: "Renamed" }),
      admin.put(`/budgets/${id}`, { total_amount: 5 }),
      guide.post("/expenses", { tour_id: id, amount: 5 }),
      guide.post("/announcements", { tour_id: id, title: "Hello", content: "Hello there" }),
      guide.post(`/tours/${id}/reports`, { report_date: day(0), summary: "A summary of the day" }),
    ]);
    expect(attempts.map((res) => res.status)).toEqual([409, 409, 409, 409, 409]);
  });

  it("deletes only unused drafts", async () => {
    const draft = await newDraft();
    expect((await admin.delete(`/tours/${draft.id}`)).status).toBe(200);
    const { id } = await createTour("completed", guide);
    expect((await admin.delete(`/tours/${id}`)).status).toBe(409);
  });

  it("accepts a one-day tour and rejects reversed or impossible dates", async () => {
    const create = (start_date: string, end_date: string) =>
      admin.post("/tours", { name: "Day trip", start_date, end_date });
    expect((await create(day(5), day(5))).status).toBe(201);
    expect((await create(day(5), day(4))).status).toBe(400);
    expect((await create("2027-02-30", "2027-03-01")).status).toBe(400);
    const tour = await newDraft();
    expect((await admin.put(`/tours/${tour.id}`, { end_date: day(1) })).status).toBe(400);
  });
});

describe("enrolment", () => {
  it("lets a tourist join and leave before the start, but not twice", async () => {
    const { id } = await createTour("planned", guide);
    expect((await outsider.post(`/tours/${id}/join`)).status).toBe(201);
    expect((await outsider.post(`/tours/${id}/join`)).status).toBe(409);
    expect((await outsider.post(`/tours/${id}/leave`)).status).toBe(200);
    expect((await outsider.post(`/tours/${id}/join`)).status).toBe(201);
  });

  it("never sells the last place twice", async () => {
    const { id } = await createTour("planned", guide);
    await pool.query(
      "UPDATE tours SET max_participants = 1, planned_participants = 1 WHERE id = $1",
      [id]
    );
    const results = await Promise.all([tourist, outsider].map((u) => u.post(`/tours/${id}/join`)));
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
  });

  it("does not open drafts or running tours for joining", async () => {
    const draft = await createTour("draft", guide);
    const running = await createTour("ongoing", guide);
    expect((await outsider.post(`/tours/${draft.id}/join`)).status).toBe(404);
    expect((await outsider.post(`/tours/${running.id}/join`)).status).toBe(409);
  });

  it("lets an admin add by email, and only tourists", async () => {
    const { id } = await createTour("planned", guide);
    const add = (email: string) => admin.post(`/tours/${id}/participants`, { email });
    expect((await add(tourist.email)).status).toBe(201);
    expect((await add(otherGuide.email)).status).toBe(400);
    expect((await add("nobody@example.com")).status).toBe(404);
    expect((await admin.delete(`/tours/${id}/participants/${tourist.id}`)).status).toBe(200);
    expect((await tourist.get(`/tours/${id}/checkpoints`)).status).toBe(404);
  });
});
