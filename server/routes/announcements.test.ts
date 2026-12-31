import { beforeAll, describe, expect, it } from "vitest";
import { createTour, createUser } from "../../tests/helpers";
import type { TestUser } from "../../tests/helpers";

let guide: TestUser, tourist: TestUser;
let tour: { id: number };

beforeAll(async () => {
  [guide, tourist] = await Promise.all([createUser("guide"), createUser("tourist")]);
  tour = await createTour("ongoing", guide, tourist);
});

const post = (tourId: number) =>
  guide.post("/announcements", { tour_id: tourId, title: "Bus time", content: "Leaves at 9" });
const alerts = async (tourId: number) =>
  (await tourist.get("/notifications")).body.data.filter(
    (row: { tour_id: number }) => row.tour_id === tourId
  );

describe("announcements", () => {
  it("records the author and notifies participants", async () => {
    const res = await post(tour.id);
    expect(res.status).toBe(201);
    expect(res.body.data.created_by).toBe(guide.id);
    const [alert] = await alerts(tour.id);
    expect(alert).toMatchObject({ type: "ANNOUNCEMENT", message: "Bus time", read_at: null });

    await tourist.put(`/notifications/${alert.id}/read`);
    expect((await alerts(tour.id))[0].read_at).not.toBeNull();
  });

  it("does not notify anyone about a draft tour", async () => {
    const draft = await createTour("draft", guide, tourist);
    expect((await post(draft.id)).status).toBe(201);
    expect(await alerts(draft.id)).toHaveLength(0);
  });

  it("validates its input", async () => {
    expect((await guide.post("/announcements", { tour_id: tour.id, title: "Hi" })).status).toBe(
      400
    );
  });
});
