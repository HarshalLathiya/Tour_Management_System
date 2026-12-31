"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "@/lib/api";

interface ApiState<T> {
  path: string | null;
  data?: T;
  error?: string;
}

/** Load `path` and keep the result. Pass null to wait. Answers for an older path are ignored. */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<ApiState<T>>({ path: null });
  const latest = useRef(path);
  latest.current = path;

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const data = await api.get<T>(path);
      if (latest.current === path) setState({ path, data });
    } catch (error) {
      // Keep showing data we already have if only a refresh failed
      if (latest.current === path) {
        setState((previous) => ({
          path,
          data: previous.path === path ? previous.data : undefined,
          error: errorText(error),
        }));
      }
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const current = path !== null && state.path === path;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: path !== null && !current,
    reload,
  };
}

/** Run a change with a busy flag and toasts. Resolves to whether it succeeded. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await action();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorText(error));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, run };
}
