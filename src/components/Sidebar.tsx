"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardCheck,
  History,
  LayoutDashboard,
  LogOut,
  Map,
  MapPin,
  Megaphone,
  ShieldAlert,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/api";

const EVERYONE: UserRole[] = ["admin", "guide", "tourist"];
const STAFF: UserRole[] = ["admin", "guide"];

const LINKS: { name: string; href: string; icon: LucideIcon; roles: UserRole[] }[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: EVERYONE },
  { name: "Tours", href: "/dashboard/tours", icon: Map, roles: EVERYONE },
  { name: "Attendance", href: "/dashboard/attendance", icon: Users, roles: STAFF },
  {
    name: "Check In",
    href: "/dashboard/attendance/checkin",
    icon: ClipboardCheck,
    roles: ["tourist"],
  },
  { name: "Safety & SOS", href: "/dashboard/safety", icon: ShieldAlert, roles: EVERYONE },
  { name: "Budget", href: "/dashboard/budget", icon: Wallet, roles: STAFF },
  { name: "Announcements", href: "/dashboard/announcements", icon: Megaphone, roles: EVERYONE },
  { name: "Users", href: "/dashboard/users", icon: UserCog, roles: ["admin"] },
  { name: "Audit Log", href: "/dashboard/audit-logs", icon: History, roles: ["admin"] },
];

interface SidebarProps {
  /** On small screens the sidebar is a drawer. */
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const links = LINKS.filter((link) => user && link.roles.includes(user.role));

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-sidebar-border bg-sidebar lg:static lg:flex",
          open ? "flex" : "hidden"
        )}
      >
        <div className="flex h-16 items-center border-b border-sidebar-border px-6">
          <Link href="/dashboard" onClick={onClose} className="flex items-center gap-2">
            <span className="gradient-primary flex h-8 w-8 items-center justify-center rounded-lg">
              <MapPin className="h-4 w-4 text-white" />
            </span>
            <span className="text-xl font-bold text-sidebar-foreground">TourSync</span>
          </Link>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {links.map(({ name, href, icon: Icon }) => {
            const active =
              pathname === href || (href === "/dashboard/tours" && pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                )}
              >
                <Icon className="h-5 w-5" />
                {name}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground hover:bg-white/10"
          >
            <LogOut className="h-5 w-5" />
            Log out
          </button>
        </div>
      </aside>
    </>
  );
}
