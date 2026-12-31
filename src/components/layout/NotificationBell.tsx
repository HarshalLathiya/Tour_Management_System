"use client";

import { useState } from "react";
import { Bell } from "lucide-react";
import { useNotifications } from "@/context/NotificationContext";
import { useAction } from "@/hooks/use-api";
import { cn, formatDateTime } from "@/lib/utils";

export function NotificationBell() {
  const { notifications, unread, connected, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const { run } = useAction();

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Notifications, ${unread} unread`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="card absolute right-0 z-50 mt-2 w-80 max-w-[90vw] shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="font-semibold">Notifications</span>
              {unread > 0 && (
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline"
                  onClick={() => run(markAllRead)}
                >
                  Mark all read
                </button>
              )}
            </div>
            {!connected && (
              <p className="bg-warning/10 px-4 py-2 text-xs text-warning">
                Live updates are paused. Reconnecting...
              </p>
            )}
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {notifications.length === 0 && (
                <li className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing yet</li>
              )}
              {notifications.map((item) => (
                <li key={item.id} className={cn("px-4 py-3", !item.read_at && "bg-primary/5")}>
                  <p
                    className={cn(
                      "text-sm font-medium",
                      item.severity === "CRITICAL" && "text-destructive"
                    )}
                  >
                    {item.title}
                  </p>
                  <p className="break-words text-sm text-muted-foreground">{item.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(item.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
