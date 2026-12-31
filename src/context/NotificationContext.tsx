"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api, readEvents } from "@/lib/api";
import type { AppNotification } from "@/types/api";

interface NotificationContextType {
  notifications: AppNotification[];
  unread: number;
  connected: boolean;
  /** Changes when an incident alert arrives, so open pages can reload. */
  incidentSignal: number;
  markAllRead: () => Promise<void>;
}

const RETRY_MS = 3000;
const MAX_RETRY_MS = 30000;
const INCIDENT_TYPES = ["SOS", "HEALTH", "INCIDENT"];

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

function announce({ title, message, severity }: AppNotification): void {
  if (severity === "CRITICAL") {
    // Stays until dismissed: an emergency must not fade away unseen
    toast.error(title, { description: message, duration: Infinity, closeButton: true });
  } else if (severity === "HIGH") toast.warning(title, { description: message });
  else toast.info(title, { description: message });
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [connected, setConnected] = useState(false);
  const [incidentSignal, setIncidentSignal] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    let delay = RETRY_MS;

    const listen = async () => {
      try {
        await readEvents<AppNotification>(
          "/notifications/stream",
          signal,
          () => {
            delay = RETRY_MS;
            setConnected(true);
            // Catch up on anything sent while disconnected
            api
              .get<AppNotification[]>("/notifications")
              .then((list) => !signal.aborted && setNotifications(list))
              .catch(() => undefined);
          },
          (notification) => {
            setNotifications((list) => [
              notification,
              ...list.filter((item) => item.id !== notification.id),
            ]);
            if (INCIDENT_TYPES.includes(notification.type)) setIncidentSignal(notification.id);
            announce(notification);
          }
        );
      } catch {
        // Reconnect below
      }
      if (signal.aborted) return;
      setConnected(false);
      timer = setTimeout(listen, delay);
      delay = Math.min(delay * 2, MAX_RETRY_MS);
    };

    void listen();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  const markAllRead = useCallback(async () => {
    await api.put("/notifications/read-all");
    const now = new Date().toISOString();
    setNotifications((list) => list.map((item) => ({ ...item, read_at: item.read_at ?? now })));
  }, []);

  const value = useMemo(
    () => ({
      notifications,
      unread: notifications.filter((item) => !item.read_at).length,
      connected,
      incidentSignal,
      markAllRead,
    }),
    [notifications, connected, incidentSignal, markAllRead]
  );
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error("useNotifications must be used within a NotificationProvider");
  return context;
}
