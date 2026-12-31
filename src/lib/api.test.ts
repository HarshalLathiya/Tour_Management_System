import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, readEvents } from "./api";
import { session } from "./session";

const user = { id: 1, email: "a@example.com", name: "Ann", role: "guide" as const };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn<typeof fetch>();
const urls = () => fetchMock.mock.calls.map(([url]) => String(url).replace(/^.*\/api/, ""));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  session.save({ token: "old", refreshToken: "refresh", user });
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  session.clear();
});

describe("api client", () => {
  it("returns the data and sends the token", async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, data: [1] }));
    expect(await api.get("/tours")).toEqual([1]);
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: "Bearer old" });
  });

  it("throws the server's message", async () => {
    fetchMock.mockResolvedValue(reply(409, { error: "This tour is full" }));
    await expect(api.post("/tours/1/join")).rejects.toMatchObject({
      message: "This tour is full",
      status: 409,
    });
  });

  it("refreshes once for simultaneous requests and retries them", async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (String(url).endsWith("/auth/refresh")) {
        return reply(200, { data: { token: "new", refreshToken: "next", user } });
      }
      const { Authorization } = init?.headers as Record<string, string>;
      return Authorization === "Bearer new" ? reply(200, { data: "ok" }) : reply(401, {});
    });
    expect(await Promise.all([api.get("/a"), api.get("/b")])).toEqual(["ok", "ok"]);
    expect(urls().filter((url) => url === "/auth/refresh")).toHaveLength(1);
    expect(session.refreshToken()).toBe("next");
  });

  it("keeps the session when the refresh fails because of a server fault", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith("/auth/refresh") ? reply(503, {}) : reply(401, {})
    );
    await expect(api.get("/a")).rejects.toBeInstanceOf(ApiError);
    expect(session.token()).toBe("old");
  });

  it("explains when the server cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.get("/a")).rejects.toMatchObject({ status: 0 });
  });

  it("reads events that are split across network chunks", async () => {
    const chunks = [': ping\n\ndata: {"id"', ':1}\n\ndata: {"id":2}\n\n'];
    const body = new ReadableStream({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(new TextEncoder().encode(chunk)));
        controller.close();
      },
    });
    // jsdom's Response does not stream, so only the parts that are used are provided
    fetchMock.mockResolvedValue({ ok: true, status: 200, body } as Response);
    const events: { id: number }[] = [];
    await readEvents<{ id: number }>("/s", new AbortController().signal, vi.fn(), (event) =>
      events.push(event)
    );
    expect(events).toEqual([{ id: 1 }, { id: 2 }]);
  });
});
