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

export function NetworkStatusProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const prevOnlineRef = useRef<boolean>(true);

  const checkConnection = useCallback(async () => {
    if (typeof window !== "undefined" && !navigator.onLine) {
      setIsOnline(false);
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);

      const response = await fetch(`/api/health?_t=${Date.now()}`, {
        method: "HEAD",
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok || (response.status >= 200 && response.status < 400)) {
        setIsOnline(true);
      } else {
        setIsOnline(false);
      }
    } catch {
      setIsOnline(false);
    }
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

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleFocus);

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkConnection();
      }
    }, 15000);

    return () => {
      clearTimeout(initialTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleFocus);
      clearInterval(intervalId);
    };
  }, [checkConnection]);

  useEffect(() => {
    onlineManager.setOnline(isOnline);

    if (!prevOnlineRef.current && isOnline) {
      void getSession();
      void queryClient.invalidateQueries();
    }

    prevOnlineRef.current = isOnline;
  }, [isOnline, queryClient]);

  return React.createElement(
    NetworkStatusContext.Provider,
    { value: isOnline },
    children
  );
}

export function useNetworkStatus() {
  return useContext(NetworkStatusContext);
}
