"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { session } from "@/lib/session";
import type { Session, SessionUser } from "@/types/api";

interface AuthContextType {
  user: SessionUser | null;
  isLoading: boolean;
  /** These reject with an ApiError when the server refuses. */
  login: (email: string, password: string) => Promise<void>;
  register: (data: { email: string; password: string; name: string }) => Promise<void>;
  /** Store a session the server just issued, for example after a password change. */
  adopt: (next: Session) => void;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    setUser(await api.get<SessionUser>("/auth/profile"));
  }, []);

  // Show the stored user at once, then confirm with the server: the role may have changed
  useEffect(() => {
    setUser(session.user());
    setIsLoading(false);
    if (session.token()) refreshUser().catch(() => undefined);
    else session.clear();
  }, [refreshUser]);

  const adopt = useCallback((next: Session) => {
    session.save(next);
    setUser(next.user);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      session.clear();
      adopt(await api.post<Session>("/auth/login", { email, password }));
    },
    [adopt]
  );

  const register = useCallback(
    async (data: { email: string; password: string; name: string }) => {
      session.clear();
      adopt(await api.post<Session>("/auth/register", data));
    },
    [adopt]
  );

  // A full page load drops everything the previous user had in memory
  const logout = useCallback(() => {
    session.clear();
    window.location.href = "/auth/login";
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, login, register, adopt, refreshUser, logout }),
    [user, isLoading, login, register, adopt, refreshUser, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
