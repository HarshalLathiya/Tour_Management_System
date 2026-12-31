export interface Position {
  latitude: number;
  longitude: number;
}

const FRESH_MS = 2 * 60 * 1000;

let last: { position: Position; at: number } | null = null;

/**
 * Follow the device. Every reading is also remembered for `recentPosition`, because a browser
 * may leave a one-off request unanswered while the page is already watching the position.
 */
export function followPosition(
  onPosition: (position: Position) => void,
  onError: (message: string) => void = () => undefined
): () => void {
  if (!navigator.geolocation) {
    onError("This browser cannot share a location. Ask your guide to mark you present.");
    return () => undefined;
  }
  const watch = navigator.geolocation.watchPosition(
    ({ coords }) => {
      const position = { latitude: coords.latitude, longitude: coords.longitude };
      last = { position, at: Date.now() };
      onPosition(position);
    },
    ({ code, PERMISSION_DENIED }) =>
      onError(
        code === PERMISSION_DENIED
          ? "Allow location access in your browser to check in, or ask your guide to mark you present."
          : "Your location is not available yet. Move to an open area."
      ),
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 }
  );
  return () => navigator.geolocation.clearWatch(watch);
}

const recent = () => (last && Date.now() - last.at < FRESH_MS ? last.position : null);

/** The position from the last two minutes, or the next reading, or null once `waitMs` is over. */
export function recentPosition(waitMs: number): Promise<Position | null> {
  const known = recent();
  if (known) return Promise.resolve(known);
  return new Promise((resolve) => {
    let stop = () => {};
    const finish = (position: Position | null) => {
      clearTimeout(timer);
      stop();
      resolve(position);
    };
    const timer = setTimeout(() => finish(null), waitMs);
    stop = followPosition(finish, () => finish(null));
  });
}
