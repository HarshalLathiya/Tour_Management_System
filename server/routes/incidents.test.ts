import http from "http";
import type { AddressInfo } from "net";
import { beforeAll, describe, expect, it } from "vitest";
import { app, createTour, createUser, pool } from "../../tests/helpers";
import type { TestUser } from "../../tests/helpers";
import { escalateStaleIncidents } from "../services/escalation.service";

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

const alertsFor = async (user: TestUser, tourId: number) =>
  (await user.get("/notifications")).body.data.filter(
    (row: { tour_id: number }) => row.tour_id === tourId
  );

describe("SOS", () => {
  it("is saved with nothing but the tour, and reaches only that tour's guide and admins", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    const res = await tourist.post("/incidents/sos", { tour_id: id });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ severity: "CRITICAL", status: "OPEN" });
    expect(await alertsFor(guide, id)).toHaveLength(1);
    expect(await alertsFor(admin, id)).toHaveLength(1);
    expect(await alertsFor(otherGuide, id)).toHaveLength(0);
  });

  it("is saved even when the optional details are malformed", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    const res = await tourist.post("/incidents/sos", {
      tour_id: id,
      location: "x".repeat(999),
      description: 42,
    });
    expect(res.status).toBe(201);
  });

  it("still alerts when the tour name is as long as allowed", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    await pool.query("UPDATE tours SET name = repeat('n', 255) WHERE id = $1", [id]);
    await tourist.post("/incidents/sos", { tour_id: id });
    expect(await alertsFor(guide, id)).toHaveLength(1);
  });

  it("arrives on every open connection in real time", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    const server = http.createServer(app).listen(0);
    const url = `http://localhost:${(server.address() as AddressInfo).port}/api/notifications/stream`;
    const listen = async () => {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${guide.token}` } });
      const reader = res.body!.getReader();
      await reader.read(); // connection comment
      return reader;
    };
    const readers = [await listen(), await listen()];
    await tourist.post("/incidents/sos", { tour_id: id, location: "Main gate" });
    for (const reader of readers) {
      const text = new TextDecoder().decode((await reader.read()).value);
      expect(JSON.parse(text.replace(/^data: /, ""))).toMatchObject({ type: "SOS", tour_id: id });
      await reader.cancel();
    }
    server.closeAllConnections();
    server.close();
  });

  it("escalates once to all staff when nobody responds", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    const { id: incidentId } = (await tourist.post("/incidents/sos", { tour_id: id })).body.data;
    await pool.query(
      "UPDATE incidents SET created_at = now() - interval '6 minutes' WHERE id = $1",
      [incidentId]
    );
    expect(await escalateStaleIncidents()).toBe(1);
    expect(await escalateStaleIncidents()).toBe(0);
    expect(await alertsFor(otherGuide, id)).toHaveLength(1);
  });
});

describe("handling an incident", () => {
  it("moves from open to in progress to resolved, with a timeline", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    const { id: incidentId } = (await tourist.post("/incidents/sos", { tour_id: id })).body.data;

    expect((await tourist.put(`/incidents/${incidentId}/respond`)).status).toBe(403);
    expect((await otherGuide.put(`/incidents/${incidentId}/respond`)).status).toBe(404);
    const claims = await Promise.all(
      [guide, admin].map((u) => u.put(`/incidents/${incidentId}/respond`))
    );
    expect(claims.map((res) => res.status).sort()).toEqual([200, 409]);

    expect((await guide.put(`/incidents/${incidentId}/resolve`, {})).status).toBe(400);
    const resolve = () =>
      guide.put(`/incidents/${incidentId}/resolve`, { resolution_notes: "Found safe" });
    expect((await resolve()).status).toBe(200);
    expect((await resolve()).status).toBe(409);

    const detail = await tourist.get(`/incidents/${incidentId}`);
    expect(detail.body.data.timeline.map((entry: { action: string }) => entry.action)).toEqual([
      "REPORTED",
      "RESPONDED",
      "RESOLVED",
    ]);
    expect(await alertsFor(tourist, id)).toHaveLength(2);
  });

  it("keeps reports private from other tourists on the tour", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    await pool.query("INSERT INTO tour_participants (tour_id, user_id) VALUES ($1, $2)", [
      id,
      outsider.id,
    ]);
    const report = await tourist.post("/incidents/health", {
      tour_id: id,
      health_category: "ILLNESS",
      description: "Feeling dizzy",
    });
    expect(report.status).toBe(201);
    expect((await outsider.get(`/incidents/${report.body.data.id}`)).status).toBe(404);
    expect((await outsider.get(`/incidents?tour_id=${id}`)).body.data).toHaveLength(0);
  });

  it("has no generic update, which is where the SQL injection was", async () => {
    const { id } = await createTour("ongoing", guide, tourist);
    const { id: incidentId } = (await tourist.post("/incidents/sos", { tour_id: id })).body.data;
    const attack = { "title=(SELECT password_hash FROM users LIMIT 1), location": "x" };
    expect((await tourist.put(`/incidents/${incidentId}`, attack)).status).toBe(404);
  });
});
