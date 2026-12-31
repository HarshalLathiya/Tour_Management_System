import { config } from "@/config";
import type { Session } from "@/types/api";
import { session } from "./session";

/** A failed request. `message` is safe to show; status 0 means the server was not reached. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
  }
}

export const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : "Something went wrong";

const OFFLINE = "Cannot reach the server. Check your connection and try again.";

const send = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const token = session.token();
  try {
    return await fetch(`${config.api.baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError(OFFLINE, 0);
  }
};

let refreshing: Promise<boolean> | null = null;

/** Exchange the refresh token for a new session. Simultaneous callers share one request. */
function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = session.refreshToken();
    if (!refreshToken) return false;
    const res = await send("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
    if (res.status === 401) return false;
    // A server fault says nothing about the session, so keep it
    if (!res.ok) throw new ApiError("The server is having trouble. Try again shortly.", res.status);
    session.save(((await res.json()) as { data: Session }).data);
    return true;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

function endSession(): void {
  session.clear();
  window.location.href = "/auth/login";
}

/** Send with the current token. On a 401, refresh once and retry, or return to the login page. */
async function authorizedFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await send(path, init);
  if (res.status !== 401 || !session.token()) return res;
  if (await refreshSession()) return send(path, init);
  endSession();
  throw new ApiError("Your session has expired. Please sign in again.", 401);
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await authorizedFetch(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(payload?.error ?? `Request failed (${res.status})`, res.status);
  }
  return payload?.data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T = unknown>(path: string, body?: unknown) => request<T>("POST", path, body),
  put: <T = unknown>(path: string, body?: unknown) => request<T>("PUT", path, body),
  delete: <T = unknown>(path: string) => request<T>("DELETE", path),
};

/**
 * Read server-sent events until the connection ends. Uses fetch because EventSource cannot
 * send an Authorization header, and tokens do not belong in URLs.
 */
export async function readEvents<T>(
  path: string,
  signal: AbortSignal,
  onOpen: () => void,
  onEvent: (event: T) => void
): Promise<void> {
  const res = await authorizedFetch(path, { signal });
  if (!res.ok || !res.body) throw new ApiError("Live updates are unavailable", res.status);
  onOpen();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += value;
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const event of events) {
      if (event.startsWith("data: ")) onEvent(JSON.parse(event.slice(6)));
    }
  }
}
