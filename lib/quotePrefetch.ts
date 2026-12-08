export interface ZenQuoteItem {
  type: "zen";
  en: string;
  author: string;
  ko?: string;
}

export interface IdiomQuoteItem {
  type: "idiom";
  hanja: string;
  hangul: string;
  meaning: string;
  pronunciation: string;
}

export type CachedQuote = ZenQuoteItem | IdiomQuoteItem;

export interface QuoteModePrefs {
  useZenQuotes: boolean;
  useIdioms: boolean;
}

export interface InitialQuotePlan {
  quote: CachedQuote | null;
  needsCommitPromotion: boolean;
  needsLiveFetch: boolean;
}

export const CURRENT_QUOTE_KEY = "ss_current_quote";
export const NEXT_QUOTE_KEY = "ss_next_prefetched_quote";
export const SESSION_PROMOTED_KEY = "ss_quote_promoted_session";
export const LEGACY_QUOTE_KEY = "last_quote_data";
export const LEGACY_IDIOM_KEY = "last_idiom_data";
export const USE_ZEN_KEY = "use_zen_quotes";
export const USE_IDIOMS_KEY = "use_idioms";
export const SHOW_ON_STARTUP_KEY = "show_quotes_on_startup";

let prefetchTimer: ReturnType<typeof setTimeout> | null = null;
let inFlightPrefetch: { generation: number; promise: Promise<CachedQuote | null> } | null = null;
let prefetchGeneration = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isValidCachedQuote(val: unknown): val is CachedQuote {
  if (!isRecord(val)) return false;

  if (val.type === "zen") {
    return (
      typeof val.en === "string" &&
      val.en.trim().length > 0 &&
      typeof val.author === "string" &&
      val.author.trim().length > 0 &&
      (val.ko === undefined || typeof val.ko === "string")
    );
  }

  if (val.type === "idiom") {
    return (
      typeof val.hanja === "string" &&
      val.hanja.trim().length > 0 &&
      typeof val.hangul === "string" &&
      val.hangul.trim().length > 0 &&
      typeof val.meaning === "string" &&
      val.meaning.trim().length > 0 &&
      typeof val.pronunciation === "string" &&
      val.pronunciation.trim().length > 0
    );
  }

  return false;
}

export function readQuoteModePrefs(): QuoteModePrefs {
  if (typeof window === "undefined") {
    return { useZenQuotes: true, useIdioms: false };
  }
  try {
    const useZenQuotes = window.localStorage.getItem(USE_ZEN_KEY) !== "false";
    const useIdioms = window.localStorage.getItem(USE_IDIOMS_KEY) === "true";
    if (!useZenQuotes && !useIdioms) {
      return { useZenQuotes: true, useIdioms: false };
    }
    return { useZenQuotes, useIdioms };
  } catch {
    return { useZenQuotes: true, useIdioms: false };
  }
}

export function matchesActiveMode(
  item: CachedQuote | null,
  prefs: QuoteModePrefs
): boolean {
  if (!item) return false;
  return item.type === "zen" ? prefs.useZenQuotes : prefs.useIdioms;
}

export function isSameQuote(
  a: CachedQuote | null,
  b: CachedQuote | null
): boolean {
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === "zen" && b.type === "zen") {
    return a.en.trim() === b.en.trim();
  }
  if (a.type === "idiom" && b.type === "idiom") {
    return a.hanja.trim() === b.hanja.trim();
  }
  return false;
}

export function pickSourceForMode(prefs: QuoteModePrefs): "zen" | "idiom" {
  if (prefs.useZenQuotes && prefs.useIdioms) {
    return Math.random() < 0.5 ? "zen" : "idiom";
  }
  return prefs.useIdioms ? "idiom" : "zen";
}

function migrateLegacyQuote(prefs: QuoteModePrefs): CachedQuote | null {
  if (typeof window === "undefined") return null;

  let legacyZen: ZenQuoteItem | null = null;
  let legacyIdiom: IdiomQuoteItem | null = null;

  try {
    const rawZen = window.localStorage.getItem(LEGACY_QUOTE_KEY);
    if (rawZen) {
      const parsed: unknown = JSON.parse(rawZen);
      if (
        isRecord(parsed) &&
        typeof parsed.en === "string" &&
        parsed.en.trim().length > 0 &&
        typeof parsed.author === "string" &&
        parsed.author.trim().length > 0
      ) {
        legacyZen = {
          type: "zen",
          en: parsed.en,
          author: parsed.author,
          ...(typeof parsed.ko === "string" && parsed.ko.trim() ? { ko: parsed.ko } : {}),
        };
      }
    }
  } catch {
    legacyZen = null;
  }

  try {
    const rawIdiom = window.localStorage.getItem(LEGACY_IDIOM_KEY);
    if (rawIdiom) {
      const parsed: unknown = JSON.parse(rawIdiom);
      if (
        isRecord(parsed) &&
        typeof parsed.hanja === "string" &&
        parsed.hanja.trim().length > 0 &&
        typeof parsed.hangul === "string" &&
        parsed.hangul.trim().length > 0 &&
        typeof parsed.meaning === "string" &&
        parsed.meaning.trim().length > 0 &&
        typeof parsed.pronunciation === "string" &&
        parsed.pronunciation.trim().length > 0
      ) {
        legacyIdiom = {
          type: "idiom",
          hanja: parsed.hanja,
          hangul: parsed.hangul,
          meaning: parsed.meaning,
          pronunciation: parsed.pronunciation,
        };
      }
    }
  } catch {
    legacyIdiom = null;
  }

  const chosen =
    (legacyZen && matchesActiveMode(legacyZen, prefs) ? legacyZen : null) ??
    (legacyIdiom && matchesActiveMode(legacyIdiom, prefs) ? legacyIdiom : null) ??
    legacyZen ??
    legacyIdiom;

  if (chosen) {
    writeCurrentQuote(chosen);
  }
  return chosen;
}

export function readCurrentQuote(prefs?: QuoteModePrefs): CachedQuote | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CURRENT_QUOTE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidCachedQuote(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Fall through to legacy migration
  }
  return migrateLegacyQuote(prefs ?? readQuoteModePrefs());
}

export function writeCurrentQuote(item: CachedQuote): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CURRENT_QUOTE_KEY, JSON.stringify(item));
    window.localStorage.removeItem(LEGACY_QUOTE_KEY);
    window.localStorage.removeItem(LEGACY_IDIOM_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function readNextPrefetchedQuote(): CachedQuote | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(NEXT_QUOTE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidCachedQuote(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeNextPrefetchedQuote(item: CachedQuote): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NEXT_QUOTE_KEY, JSON.stringify(item));
  } catch {
    // Ignore storage errors
  }
}

export function clearNextPrefetchedQuote(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(NEXT_QUOTE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isSessionPromoted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(SESSION_PROMOTED_KEY) === "true";
  } catch {
    return false;
  }
}

export function markSessionPromoted(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_PROMOTED_KEY, "true");
  } catch {
    // Ignore sessionStorage errors
  }
}

export function peekInitialQuoteState(
  prefs: QuoteModePrefs,
  isOnline: boolean
): InitialQuotePlan {
  const promoted = isSessionPromoted();
  const next = readNextPrefetchedQuote();
  const current = readCurrentQuote(prefs);

  if (!promoted) {
    if (next && matchesActiveMode(next, prefs)) {
      return { quote: next, needsCommitPromotion: true, needsLiveFetch: false };
    }
    if (!isOnline) {
      return { quote: current, needsCommitPromotion: false, needsLiveFetch: false };
    }
    return { quote: null, needsCommitPromotion: false, needsLiveFetch: true };
  }

  if (current) {
    return { quote: current, needsCommitPromotion: false, needsLiveFetch: false };
  }
  if (next && matchesActiveMode(next, prefs)) {
    return { quote: next, needsCommitPromotion: true, needsLiveFetch: false };
  }
  return { quote: null, needsCommitPromotion: false, needsLiveFetch: isOnline };
}

export async function translateQuoteText(text: string): Promise<string | null> {
  try {
    const res = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (isRecord(data) && typeof data.ko === "string" && data.ko.trim()) {
      return data.ko;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchSingleQuote(
  source: "zen" | "idiom",
  includeTranslation: boolean
): Promise<CachedQuote> {
  if (source === "zen") {
    const res = await fetch("/api/quotes", { cache: "no-store" });
    if (!res.ok) {
      throw new Error("Failed to fetch quote");
    }
    const data: unknown = await res.json();
    if (!isRecord(data) || typeof data.en !== "string" || !data.en.trim()) {
      throw new Error("Invalid quote response");
    }
    const author =
      typeof data.author === "string" && data.author.trim()
        ? data.author
        : "Unknown";
    let ko: string | undefined;

    if (includeTranslation) {
      const translated = await translateQuoteText(data.en);
      if (translated) {
        ko = translated;
      }
    }

    return {
      type: "zen",
      en: data.en,
      author,
      ...(ko ? { ko } : {}),
    };
  }

  const res = await fetch("/api/idioms", { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Failed to fetch idiom");
  }
  const data: unknown = await res.json();
  if (
    !isRecord(data) ||
    typeof data.hanja !== "string" ||
    !data.hanja.trim() ||
    typeof data.hangul !== "string" ||
    !data.hangul.trim() ||
    typeof data.meaning !== "string" ||
    !data.meaning.trim() ||
    typeof data.pronunciation !== "string" ||
    !data.pronunciation.trim()
  ) {
    throw new Error("Invalid idiom response");
  }

  return {
    type: "idiom",
    hanja: data.hanja,
    hangul: data.hangul,
    meaning: data.meaning,
    pronunciation: data.pronunciation,
  };
}

export async function fetchFreshQuoteForMode(
  prefs: QuoteModePrefs,
  avoid: CachedQuote | null,
  options: { includeTranslation: boolean }
): Promise<CachedQuote> {
  const first = await fetchSingleQuote(
    pickSourceForMode(prefs),
    options.includeTranslation
  );

  if (avoid && isSameQuote(first, avoid)) {
    try {
      return await fetchSingleQuote(
        pickSourceForMode(prefs),
        options.includeTranslation
      );
    } catch {
      return first;
    }
  }

  return first;
}

export function scheduleBackgroundPrefetch(options?: {
  delayMs?: number;
  isOnline?: boolean;
  avoid?: CachedQuote | null;
  force?: boolean;
}): void {
  if (
    typeof window === "undefined" ||
    options?.isOnline === false ||
    window.navigator.onLine === false
  ) {
    return;
  }

  const prefs = readQuoteModePrefs();
  if (!options?.force && matchesActiveMode(readNextPrefetchedQuote(), prefs)) {
    return;
  }

  if (
    !options?.force &&
    inFlightPrefetch &&
    inFlightPrefetch.generation === prefetchGeneration
  ) {
    return;
  }

  if (prefetchTimer !== null) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }

  const delayMs = options?.delayMs ?? 800;
  prefetchTimer = setTimeout(() => {
    prefetchTimer = null;
    if (typeof window === "undefined" || window.navigator.onLine === false) {
      return;
    }

    const gen = prefetchGeneration;
    if (!options?.force && inFlightPrefetch && inFlightPrefetch.generation === gen) {
      return;
    }

    const avoidQuote = options?.avoid ?? readCurrentQuote();
    const promise = (async (): Promise<CachedQuote | null> => {
      try {
        const latestPrefs = readQuoteModePrefs();
        const item = await fetchFreshQuoteForMode(latestPrefs, avoidQuote, {
          includeTranslation: true,
        });
        if (
          gen === prefetchGeneration &&
          matchesActiveMode(item, readQuoteModePrefs())
        ) {
          writeNextPrefetchedQuote(item);
          return item;
        }
        return null;
      } catch {
        // Silent Fail for background prefetch
        return null;
      } finally {
        if (inFlightPrefetch && inFlightPrefetch.generation === gen) {
          inFlightPrefetch = null;
        }
      }
    })();

    inFlightPrefetch = { generation: gen, promise };
  }, delayMs);
}

export function syncPrefetchForModeChange(
  nextPrefs: QuoteModePrefs,
  isOnline: boolean
): void {
  const existing = readNextPrefetchedQuote();
  if (existing && matchesActiveMode(existing, nextPrefs)) {
    return;
  }

  prefetchGeneration += 1;
  if (prefetchTimer !== null) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
  inFlightPrefetch = null;
  clearNextPrefetchedQuote();

  if (
    isOnline &&
    typeof window !== "undefined" &&
    window.navigator.onLine !== false
  ) {
    scheduleBackgroundPrefetch({
      delayMs: 250,
      isOnline: true,
      force: true,
    });
  }
}

export async function consumeNextOrFetchQuote(
  prefs: QuoteModePrefs,
  avoid: CachedQuote | null
): Promise<CachedQuote> {
  if (inFlightPrefetch) {
    const resolved = await inFlightPrefetch.promise;
    if (
      resolved &&
      matchesActiveMode(resolved, prefs) &&
      !isSameQuote(resolved, avoid)
    ) {
      clearNextPrefetchedQuote();
      return resolved;
    }
  }

  return fetchFreshQuoteForMode(prefs, avoid, { includeTranslation: false });
}
