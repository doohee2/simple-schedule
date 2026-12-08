"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import {
  CachedQuote,
  SHOW_ON_STARTUP_KEY,
  USE_IDIOMS_KEY,
  USE_ZEN_KEY,
  clearNextPrefetchedQuote,
  consumeNextOrFetchQuote,
  markSessionPromoted,
  matchesActiveMode,
  peekInitialQuoteState,
  readNextPrefetchedQuote,
  readQuoteModePrefs,
  scheduleBackgroundPrefetch,
  syncPrefetchForModeChange,
  translateQuoteText,
  writeCurrentQuote,
} from "@/lib/quotePrefetch";

export function usePrefetchedQuote() {
  const isOnline = useNetworkStatus();
  const isOffline = !isOnline;

  const [useZenQuotes, setUseZenQuotes] = useState<boolean>(() =>
    readQuoteModePrefs().useZenQuotes
  );
  const [useIdioms, setUseIdioms] = useState<boolean>(() =>
    readQuoteModePrefs().useIdioms
  );
  const [showOnStartup, setShowOnStartup] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem(SHOW_ON_STARTUP_KEY) !== "false";
    } catch {
      return true;
    }
  });

  const [initialPlan] = useState(() =>
    peekInitialQuoteState(readQuoteModePrefs(), isOnline)
  );
  const [currentQuote, setCurrentQuote] = useState<CachedQuote | null>(
    initialPlan.quote
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    initialPlan.needsLiveFetch && isOnline
  );
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const didInitRef = useRef(false);
  const liveFetchRef = useRef<Promise<CachedQuote> | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!didInitRef.current) {
      didInitRef.current = true;

      if (initialPlan.needsCommitPromotion && initialPlan.quote) {
        writeCurrentQuote(initialPlan.quote);
        clearNextPrefetchedQuote();
        markSessionPromoted();
        if (isOnline) {
          scheduleBackgroundPrefetch({
            delayMs: 800,
            isOnline: true,
            avoid: initialPlan.quote,
          });
        }
      } else if (initialPlan.needsLiveFetch && isOnline) {
        liveFetchRef.current = consumeNextOrFetchQuote(
          readQuoteModePrefs(),
          null
        ).then((fetched) => {
          writeCurrentQuote(fetched);
          clearNextPrefetchedQuote();
          markSessionPromoted();
          scheduleBackgroundPrefetch({
            delayMs: 800,
            isOnline: true,
            avoid: fetched,
          });
          return fetched;
        });
      } else if (isOnline) {
        scheduleBackgroundPrefetch({
          delayMs: 800,
          isOnline: true,
          avoid: initialPlan.quote,
        });
      }
    }

    if (liveFetchRef.current) {
      liveFetchRef.current
        .then((fetched) => {
          if (!cancelled) {
            setCurrentQuote(fetched);
            setFetchError(null);
            setIsLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setFetchError("인용구를 불러오지 못했습니다.");
            setIsLoading(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [initialPlan, isOnline]);

  const refreshQuote = useCallback(async () => {
    if (isOffline || isRefreshing) return;

    const prefs = readQuoteModePrefs();
    const next = readNextPrefetchedQuote();

    if (next && matchesActiveMode(next, prefs)) {
      writeCurrentQuote(next);
      clearNextPrefetchedQuote();
      markSessionPromoted();
      setCurrentQuote(next);
      setFetchError(null);
      scheduleBackgroundPrefetch({
        delayMs: 300,
        isOnline: true,
        avoid: next,
        force: true,
      });
      return;
    }

    setIsRefreshing(true);
    try {
      const fetched = await consumeNextOrFetchQuote(prefs, currentQuote);
      writeCurrentQuote(fetched);
      clearNextPrefetchedQuote();
      markSessionPromoted();
      setCurrentQuote(fetched);
      setFetchError(null);
      scheduleBackgroundPrefetch({
        delayMs: 300,
        isOnline: true,
        avoid: fetched,
        force: true,
      });
    } catch {
      // Silent Fail if an existing quote is already displayed
      if (!currentQuote) {
        setFetchError("인용구를 불러오지 못했습니다.");
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [isOffline, isRefreshing, currentQuote]);

  const requestTranslation = useCallback(async () => {
    if (
      !currentQuote ||
      currentQuote.type !== "zen" ||
      currentQuote.ko ||
      isOffline ||
      isTranslating
    ) {
      return;
    }

    const targetEn = currentQuote.en;
    setIsTranslating(true);
    try {
      const ko = await translateQuoteText(targetEn);
      if (ko) {
        setCurrentQuote((prev) => {
          if (!prev || prev.type !== "zen" || prev.en !== targetEn) {
            return prev;
          }
          const updated = { ...prev, ko };
          writeCurrentQuote(updated);
          return updated;
        });
      }
    } finally {
      setIsTranslating(false);
    }
  }, [currentQuote, isOffline, isTranslating]);

  const toggleZenQuotes = useCallback(
    (val: boolean) => {
      if (!val && !useIdioms) return;
      setUseZenQuotes(val);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(USE_ZEN_KEY, val ? "true" : "false");
      }
      syncPrefetchForModeChange(
        { useZenQuotes: val, useIdioms },
        isOnline
      );
    },
    [useIdioms, isOnline]
  );

  const toggleIdioms = useCallback(
    (val: boolean) => {
      if (!val && !useZenQuotes) return;
      setUseIdioms(val);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(USE_IDIOMS_KEY, val ? "true" : "false");
      }
      syncPrefetchForModeChange(
        { useZenQuotes, useIdioms: val },
        isOnline
      );
    },
    [useZenQuotes, isOnline]
  );

  const toggleShowOnStartup = useCallback((val: boolean) => {
    setShowOnStartup(val);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        SHOW_ON_STARTUP_KEY,
        val ? "true" : "false"
      );
    }
  }, []);

  const errorMessage =
    !currentQuote && !isLoading
      ? (fetchError ??
          (isOffline ? "오프라인 상태이며 저장된 인용구가 없습니다." : null))
      : null;

  return {
    currentQuote,
    isLoading,
    isRefreshing,
    isTranslating,
    errorMessage,
    isOffline,
    useZenQuotes,
    useIdioms,
    showOnStartup,
    refreshQuote,
    requestTranslation,
    toggleZenQuotes,
    toggleIdioms,
    toggleShowOnStartup,
  };
}
