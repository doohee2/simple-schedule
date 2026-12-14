"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { getSession } from "next-auth/react";

const NetworkStatusContext = createContext<boolean>(true);
const NetworkCheckContext = createContext<() => Promise<boolean>>(
  async () => true
);

const ONLINE_POLL_INTERVAL_MS = 15000;
const OFFLINE_POLL_INTERVAL_MS = 5000;

export function NetworkStatusProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const prevOnlineRef = useRef<boolean>(true);
  const inFlightCheckRef = useRef<Promise<boolean> | null>(null);

  const checkConnection = useCallback(async (): Promise<boolean> => {
    if (inFlightCheckRef.current) {
      return inFlightCheckRef.current;
    }

    const task = (async (): Promise<boolean> => {
      if (typeof window !== "undefined" && !navigator.onLine) {
        setIsOnline(false);
        return false;
      }

      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        const controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), 1200);

        const response = await fetch(`/api/health?_t=${Date.now()}`, {
          method: "HEAD",
          cache: "no-store",
          headers: {
            "Cache-Control": "no-cache",
            Pragma: "no-cache",
          },
          signal: controller.signal,
        });

        const reachable =
          response.ok || (response.status >= 200 && response.status < 400);
        setIsOnline(reachable);
        return reachable;
      } catch {
        setIsOnline(false);
        return false;
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
        inFlightCheckRef.current = null;
      }
    })();

    inFlightCheckRef.current = task;
    return task;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const initialTimer = setTimeout(() => {
      void checkConnection();
    }, 0);

    const handleOnline = () => {
      void checkConnection();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleFocus = () => {
      void checkConnection();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkConnection();
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearTimeout(initialTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [checkConnection]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const intervalMs = isOnline
      ? ONLINE_POLL_INTERVAL_MS
      : OFFLINE_POLL_INTERVAL_MS;

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkConnection();
      }
    }, intervalMs);

    return () => {
      clearInterval(intervalId);
    };
  }, [isOnline, checkConnection]);

  useEffect(() => {
    onlineManager.setOnline(isOnline);

    if (!prevOnlineRef.current && isOnline) {
      void getSession();
      void queryClient.invalidateQueries();
    }

    prevOnlineRef.current = isOnline;
  }, [isOnline, queryClient]);

  return React.createElement(
    NetworkCheckContext.Provider,
    { value: checkConnection },
    React.createElement(
      NetworkStatusContext.Provider,
      { value: isOnline },
      children
    )
  );
}

export function useNetworkStatus(): boolean {
  return useContext(NetworkStatusContext);
}

export function useNetworkCheck(): () => Promise<boolean> {
  return useContext(NetworkCheckContext);
}
