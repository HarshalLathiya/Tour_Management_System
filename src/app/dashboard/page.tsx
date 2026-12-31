"use client";

import { useAuth } from "@/context/AuthContext";
import { DashboardOverview } from "@/components/dashboard/DashboardOverview";

export default function DashboardPage() {
  const { user } = useAuth();
  return user && <DashboardOverview user={user} />;
}
