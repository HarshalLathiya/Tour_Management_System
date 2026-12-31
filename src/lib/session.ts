import { config } from "@/config";
import type { Session, SessionUser } from "@/types/api";

const { tokenKey, refreshTokenKey, userKey, sessionCookie, sessionMaxAge } = config.auth;
const inBrowser = () => typeof window !== "undefined";

/** Tokens live in localStorage; the cookie is only a marker for the Next.js middleware. */
export const session = {
  token: () => (inBrowser() ? localStorage.getItem(tokenKey) : null),
  refreshToken: () => (inBrowser() ? localStorage.getItem(refreshTokenKey) : null),

  user(): SessionUser | null {
    if (!inBrowser()) return null;
    try {
      return JSON.parse(localStorage.getItem(userKey) ?? "null");
    } catch {
      return null;
    }
  },

  save({ token, refreshToken, user }: Session): void {
    localStorage.setItem(tokenKey, token);
    localStorage.setItem(refreshTokenKey, refreshToken);
    localStorage.setItem(userKey, JSON.stringify(user));
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${sessionCookie}=1; path=/; max-age=${sessionMaxAge}; SameSite=Lax${secure}`;
  },

  clear(): void {
    [tokenKey, refreshTokenKey, userKey].forEach((key) => localStorage.removeItem(key));
    document.cookie = `${sessionCookie}=; path=/; max-age=0`;
  },
};
