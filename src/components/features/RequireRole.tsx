"use client";

import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types/api";
import { EmptyState } from "./EmptyState";

/** Keeps people out of pages that are no use to them. The API enforces the real permissions. */
export function RequireRole({ roles, children }: { roles: UserRole[]; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!roles.includes(user.role)) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="This page is not available to you"
        description="Ask an administrator if you think you need access."
      />
    );
  }
  return <>{children}</>;
}
