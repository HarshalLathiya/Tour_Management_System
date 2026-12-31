"use client";

import { useAuth } from "@/context/AuthContext";
import { DashboardClient } from "./dashboard-client";

export default function DashboardPage() {
  const { user } = useAuth();
  return user && <DashboardClient user={user} />;
}
