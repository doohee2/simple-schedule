"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import {
  loadOfflineSession,
  OFFLINE_SESSION_EVENT,
  OfflineSessionSnapshot,
  saveOfflineSession,
} from "@/lib/offlineCache";

const SERVER_SNAPSHOT: OfflineSessionSnapshot | null = null;

export function useEffectiveUser() {
  const { data: session, status } = useSession();
  const isOnline = useNetworkStatus();

  const subscribe = useCallback((onStoreChange: () => void) => {
    if (typeof window === "undefined") return () => {};
    const handleChange = () => onStoreChange();
    window.addEventListener(OFFLINE_SESSION_EVENT, handleChange);
    window.addEventListener("storage", handleChange);
    return () => {
      window.removeEventListener(OFFLINE_SESSION_EVENT, handleChange);
      window.removeEventListener("storage", handleChange);
    };
  }, []);

  const offlineSession = useSyncExternalStore(
    subscribe,
    loadOfflineSession,
    () => SERVER_SNAPSHOT
  );

  useEffect(() => {
    if (status === "authenticated" && session?.user?.email) {
      saveOfflineSession({
        email: session.user.email,
        name: session.user.name,
        image: session.user.image,
      });
    }
  }, [status, session?.user?.email, session?.user?.name, session?.user?.image]);

  const isAuthenticated =
    status === "authenticated" && Boolean(session?.user?.email);
  const isOfflineAuthenticated =
    !isOnline && !isAuthenticated && Boolean(offlineSession?.email);
  const isOptimisticSession =
    status === "loading" && !isAuthenticated && Boolean(offlineSession?.email);
  const hasEffectiveSession =
    isAuthenticated || isOfflineAuthenticated || isOptimisticSession;

  const email = isAuthenticated
    ? session?.user?.email ?? null
    : isOfflineAuthenticated || isOptimisticSession
      ? offlineSession?.email ?? null
      : null;

  const name = isAuthenticated
    ? session?.user?.name ?? null
    : isOfflineAuthenticated || isOptimisticSession
      ? offlineSession?.name ?? null
      : null;

  const image = isAuthenticated
    ? session?.user?.image ?? null
    : isOfflineAuthenticated || isOptimisticSession
      ? offlineSession?.image ?? null
      : null;

  return {
    email,
    name,
    image,
    isAuthenticated,
    isOfflineAuthenticated,
    isOptimisticSession,
    hasEffectiveSession,
  };
}
