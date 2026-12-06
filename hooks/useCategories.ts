"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchWithSessionRetry } from "@/lib/fetchWithSessionRetry";
import { useEffectiveUser } from "@/hooks/useEffectiveUser";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import {
  CustomCategory,
  DEFAULT_CATEGORIES,
  normalizeCategories,
} from "@/types/category";

export const CATEGORIES_CHANGE_EVENT = "custom_categories_change";

const STORAGE_KEY_PREFIX = "custom_categories_";
const SERVER_SNAPSHOT: CustomCategory[] = DEFAULT_CATEGORIES;

const snapshotCache = new Map<
  string,
  { raw: string | null; value: CustomCategory[] }
>();

function getStorageKey(email?: string | null): string {
  return `${STORAGE_KEY_PREFIX}${email || "guest"}`;
}

function readCachedCategories(storageKey: string): CustomCategory[] {
  if (typeof window === "undefined") {
    return SERVER_SNAPSHOT;
  }

  const raw = window.localStorage.getItem(storageKey);
  const cached = snapshotCache.get(storageKey);
  if (cached && cached.raw === raw) {
    return cached.value;
  }

  let value = SERVER_SNAPSHOT;
  if (raw) {
    try {
      value = normalizeCategories(JSON.parse(raw));
    } catch {
      value = SERVER_SNAPSHOT;
    }
  }

  snapshotCache.set(storageKey, { raw, value });
  return value;
}

function writeCachedCategories(
  storageKey: string,
  categories: CustomCategory[]
): void {
  if (typeof window === "undefined") return;
  const normalized = normalizeCategories(categories);
  const serialized = JSON.stringify(normalized);
  const currentRaw = window.localStorage.getItem(storageKey);
  if (currentRaw !== serialized) {
    window.localStorage.setItem(storageKey, serialized);
    snapshotCache.set(storageKey, { raw: serialized, value: normalized });
    window.dispatchEvent(new Event(CATEGORIES_CHANGE_EVENT));
  }
}

export function useCategories() {
  const { email, isAuthenticated } = useEffectiveUser();
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();
  const storageKey = getStorageKey(email);

  const subscribe = useCallback((onStoreChange: () => void) => {
    if (typeof window === "undefined") return () => {};
    const handleChange = () => onStoreChange();
    window.addEventListener(CATEGORIES_CHANGE_EVENT, handleChange);
    window.addEventListener("storage", handleChange);
    return () => {
      window.removeEventListener(CATEGORIES_CHANGE_EVENT, handleChange);
      window.removeEventListener("storage", handleChange);
    };
  }, []);

  const getSnapshot = useCallback(
    () => readCachedCategories(storageKey),
    [storageKey]
  );

  const categories = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => SERVER_SNAPSHOT
  );

  const { isLoading } = useQuery({
    queryKey: ["user-categories", email],
    queryFn: async () => {
      const res = await fetchWithSessionRetry("/api/settings/categories");
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error("Unauthorized");
        }
        throw new Error("Failed to fetch categories");
      }
      const data = await res.json();
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        const normalized = normalizeCategories(data.categories);
        writeCachedCategories(storageKey, normalized);
        return normalized;
      }
      return null;
    },
    enabled: isAuthenticated && isOnline,
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  const saveMutation = useMutation({
    mutationFn: async (nextCategories: CustomCategory[]) => {
      const normalized = normalizeCategories(nextCategories);

      if (isAuthenticated && isOnline) {
        const res = await fetchWithSessionRetry("/api/settings/categories", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ categories: normalized }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "카테고리 설정을 저장할 수 없습니다.");
        }
        return normalizeCategories(data.categories || normalized);
      }

      return normalized;
    },
    onSuccess: (savedCategories) => {
      writeCachedCategories(storageKey, savedCategories);
      queryClient.setQueryData(["user-categories", email], savedCategories);
    },
  });

  const visibleCategories = useMemo(
    () => categories.filter((cat) => cat.isVisible),
    [categories]
  );

  const visibleKeywordCategories = useMemo(
    () => visibleCategories.filter((cat) => cat.kind === "keyword"),
    [visibleCategories]
  );

  return {
    categories,
    visibleCategories,
    visibleKeywordCategories,
    isLoading,
    isSaving: saveMutation.isPending,
    saveCategories: saveMutation.mutateAsync,
  };
}
