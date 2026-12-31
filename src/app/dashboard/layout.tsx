"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, User } from "lucide-react";
import { LoadingPage } from "@/components/shared";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { SOSButton } from "@/components/safety/SOSButton";
import Sidebar from "@/components/layout/Sidebar";
import { useAuth } from "@/context/AuthContext";
import { NotificationProvider } from "@/context/NotificationContext";
import { useApi } from "@/hooks/use-api";
import type { Tour, UserRole } from "@/types";

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrator",
  guide: "Tour Guide",
  tourist: "Participant",
};

/** Within reach on every page while a tourist is travelling. */
function TravellerSOS() {
  const { data } = useApi<Tour[]>("/tours?status=ongoing");
  return data?.[0] ? <SOSButton tourId={data[0].id} /> : null;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) router.replace("/auth/login");
  }, [isLoading, user, router]);

  if (!user) return <LoadingPage />;

  return (
    <NotificationProvider>
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 lg:px-8">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Open menu"
                className="rounded-lg p-2 hover:bg-muted lg:hidden"
                onClick={() => setMenuOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="hidden font-semibold sm:block">{ROLE_LABELS[user.role]}</span>
            </div>
            <div className="flex items-center gap-3">
              {user.role === "tourist" && <TravellerSOS />}
              <NotificationBell />
              <Link
                href="/dashboard/profile"
                aria-label="My profile"
                className="flex items-center gap-2 rounded-full bg-muted p-1 hover:bg-muted/80 sm:pr-3"
              >
                <span className="gradient-primary flex h-8 w-8 items-center justify-center rounded-full text-white">
                  <User className="h-4 w-4" />
                </span>
                <span className="hidden max-w-40 truncate text-sm font-medium sm:block">
                  {user.name}
                </span>
              </Link>
            </div>
          </header>
          <main className="flex-1 overflow-y-auto bg-muted/30 p-4 lg:p-8">{children}</main>
        </div>
      </div>
    </NotificationProvider>
  );
}
