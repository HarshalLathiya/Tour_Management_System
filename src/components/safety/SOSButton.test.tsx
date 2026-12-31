import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();

/** A fresh module each time, because the last known position is remembered. */
async function openDialog(geolocation?: Partial<Geolocation>) {
  Object.defineProperty(navigator, "geolocation", { value: geolocation, configurable: true });
  vi.resetModules();
  vi.doMock("@/lib/api", () => ({ api: { post }, errorText: String }));
  const { SOSButton } = await import("./SOSButton");
  render(<SOSButton tourId={7} />);
  fireEvent.click(screen.getByRole("button", { name: "SOS" }));
  return screen.getByRole("button", { name: "Send SOS now" });
}

beforeEach(() => {
  post.mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  post.mockReset();
});

describe("SOSButton", () => {
  it("includes the position", async () => {
    const send = await openDialog({
      watchPosition: (onPosition) => {
        onPosition({ coords: { latitude: 38.7, longitude: -9.1 } } as GeolocationPosition);
        return 1;
      },
      clearWatch: vi.fn(),
    });
    fireEvent.click(send);
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        "/incidents/sos",
        expect.objectContaining({ tour_id: 7, location: "38.700000, -9.100000" })
      )
    );
  });

  it("still sends when the browser has no location", async () => {
    fireEvent.click(await openDialog());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls).toEqual([["/incidents/sos", { tour_id: 7 }]]);
  });
});
