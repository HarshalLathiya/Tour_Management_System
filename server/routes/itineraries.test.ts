import { beforeAll, describe, expect, it } from "vitest";
import { createTour, createUser, day } from "../../tests/helpers";
import type { TestUser } from "../../tests/helpers";

let guide: TestUser, tourist: TestUser;
let tour: { id: number };

beforeAll(async () => {
  [guide, tourist] = await Promise.all([createUser("guide"), createUser("tourist")]);
  tour = await createTour("ongoing", guide, tourist);
});

describe("itinerary rules", () => {
  it("keeps items inside the tour dates and in time order", async () => {
    const create = (extra: object) =>
      guide.post("/itineraries", { tour_id: tour.id, title: "Museum", date: day(0), ...extra });
    expect((await create({ date: day(30) })).status).toBe(400);
    expect((await create({ start_time: "10:00", end_time: "09:00" })).status).toBe(400);
    expect((await create({ start_time: "25:00" })).status).toBe(400);
    const item = (await create({ start_time: "09:00", end_time: "10:00" })).body.data;
    expect((await guide.put(`/itineraries/${item.id}`, { end_time: "09:00" })).status).toBe(400);
  });
});

describe("itinerary listing", () => {
  it("is ordered by date and then start time", async () => {
    const own = await createTour("ongoing", guide, tourist);
    for (const [title, date, start_time] of [
      ["Third", day(1), "15:00"],
      ["First", day(0), "18:00"],
      ["Second", day(1), "09:00"],
    ]) {
      await guide.post("/itineraries", { tour_id: own.id, title, date, start_time });
    }
    const { data } = (await tourist.get(`/itineraries?tour_id=${own.id}`)).body;
    expect(data.map((item: { title: string }) => item.title)).toEqual(["First", "Second", "Third"]);
  });

  it("rejects ids that are not numbers", async () => {
    expect((await tourist.get("/itineraries/abc")).status).toBe(400);
    expect((await tourist.get("/itineraries?tour_id=1;DROP")).status).toBe(400);
  });
});
