import { beforeAll, describe, expect, it } from "vitest";
import { createTour, createUser, day } from "../../tests/helpers";
import type { TestUser } from "../../tests/helpers";
import { BaseModel } from "../models";

let admin: TestUser, guide: TestUser, otherGuide: TestUser, tourist: TestUser, outsider: TestUser;
let tour: { id: number; checkpointId: number };

beforeAll(async () => {
  [admin, guide, otherGuide, tourist, outsider] = await Promise.all([
    createUser("admin"),
    createUser("guide"),
    createUser("guide"),
    createUser("tourist"),
    createUser("tourist"),
  ]);
  tour = await createTour("ongoing", guide, tourist);
});

describe.each([
  ["/announcements", { title: "Bus time", content: "The bus leaves at 9" }, { title: "Bus at 10" }],
  ["/itineraries", { title: "City walk", date: day(1) }, { title: "Harbour walk" }],
  [
    "/safety",
    { title: "Stay together", description: "Do not leave the group alone" },
    { severity: "high" },
  ],
])("%s", (path, item, change) => {
  it("is managed by the tour's staff and read by its members only", async () => {
    const body = { tour_id: tour.id, ...item };
    expect((await tourist.post(path, body)).status).toBe(403);
    expect((await otherGuide.post(path, body)).status).toBe(404);
    const created = await guide.post(path, body);
    expect(created.status).toBe(201);
    const url = `${path}/${created.body.data.id}`;

    expect((await tourist.get(url)).status).toBe(200);
    expect((await outsider.get(url)).status).toBe(404);
    expect((await outsider.get(`${path}?tour_id=${tour.id}`)).body.data).toEqual([]);
    expect((await tourist.get(`${path}?tour_id=${tour.id}`)).body.data).toHaveLength(1);

    expect((await otherGuide.put(url, change)).status).toBe(404);
    expect((await guide.put(url, change)).body.data).toMatchObject(change);
    expect((await tourist.delete(url)).status).toBe(403);
    expect((await admin.delete(url)).status).toBe(200);
    expect((await guide.get(url)).status).toBe(404);
  });
});

describe("budget and expenses", () => {
  it("lets only admins set the budget", async () => {
    const save = (user: TestUser) => user.put(`/budgets/${tour.id}`, { total_amount: 2000 });
    expect((await tourist.get(`/budgets/${tour.id}`)).status).toBe(200);
    expect((await save(tourist)).status).toBe(403);
    expect((await save(guide)).status).toBe(403);
    expect((await save(admin)).status).toBe(200);
  });

  it("keeps the spent total equal to the expenses, even when they arrive together", async () => {
    const spent = async () =>
      Number((await admin.get(`/budgets/${tour.id}`)).body.data.spent_amount);
    const add = (amount: number) => guide.post("/expenses", { tour_id: tour.id, amount });
    const [first] = await Promise.all([add(10.1), add(20.2), add(30.3)]);
    expect(await spent()).toBeCloseTo(60.6);
    await guide.put(`/expenses/${first.body.data.id}`, { amount: 5 });
    expect(await spent()).toBeCloseTo(55.5);
    await guide.delete(`/expenses/${first.body.data.id}`);
    expect(await spent()).toBeCloseTo(50.5);
    expect((await tourist.get("/expenses")).status).toBe(403);
    expect((await otherGuide.post("/expenses", { tour_id: tour.id, amount: 1 })).status).toBe(404);
  });
});

describe("checkpoints and reports", () => {
  it("adds checkpoints in order and protects ones with attendance", async () => {
    const own = await createTour("ongoing", guide, tourist);
    const path = `/tours/${own.id}/checkpoints`;
    const added = await guide.post(path, { name: "Museum", latitude: 10, longitude: 20 });
    expect(added.body.data.sequence_order).toBe(2);
    await guide.post("/attendance", {
      user_id: tourist.id,
      tour_id: own.id,
      checkpoint_id: own.checkpointId,
      date: day(0),
      status: "present",
    });
    expect((await guide.delete(`${path}/${own.checkpointId}`)).status).toBe(409);
    expect((await guide.delete(`${path}/${added.body.data.id}`)).status).toBe(200);
  });

  it("keeps one searchable report per day", async () => {
    const path = `/tours/${tour.id}/reports`;
    const save = (summary: string) => guide.post(path, { report_date: day(0), summary });
    await save("Visited the harbour");
    expect((await save("Visited the old harbour")).status).toBe(201);
    expect((await guide.get(path)).body.data).toHaveLength(1);
    expect((await guide.get(`${path}?search=museum`)).body.data).toHaveLength(0);
    expect((await tourist.get(path)).status).toBe(403);
    expect((await admin.get(`/tours/${tour.id}/summary`)).body.data.report_count).toBe(1);
  });
});

describe("audit log", () => {
  it("records actions, is admin only and cannot be written through the API", async () => {
    await guide.post("/announcements", { tour_id: tour.id, title: "Audit me", content: "Hello" });
    const { logs } = (await admin.get("/audit-logs?search=announcement")).body.data;
    expect(logs[0]).toMatchObject({ action: "CREATE", user_id: guide.id });
    expect((await tourist.get("/audit-logs")).status).toBe(403);
    expect((await admin.post("/audit-logs", { action: "FAKE" })).status).toBe(404);
  });
});

describe("BaseModel", () => {
  it("refuses column names that are not plain identifiers", async () => {
    const model = new BaseModel("users");
    await expect(model.updateById(admin.id, { "name = 'x', role": "admin" })).rejects.toThrow(
      /Invalid column name/
    );
  });
});

describe("dashboard", () => {
  it("counts only what the user can see", async () => {
    const stats = (await tourist.get("/dashboard/stats")).body.data;
    expect(stats.ongoing).toBe(2);
    expect((await outsider.get("/dashboard/stats")).body.data.ongoing).toBe(0);
  });
});
