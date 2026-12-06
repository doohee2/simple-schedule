import type {
  CalendarEvent,
  CalendarListEntry,
  HabitSummaryMap,
} from "@/hooks/useCalendar";

export const OFFLINE_SESSION_EVENT = "offline_session_change";

const SESSION_SNAPSHOT_KEY = "offline_session_snapshot";
const EVENTS_KEY_PREFIX = "offline_calendar_events_";
const CALENDAR_LIST_KEY_PREFIX = "offline_calendar_list_";
const HABIT_SUMMARY_KEY_PREFIX = "offline_habit_summary_";

export interface OfflineSessionSnapshot {
  email: string;
  name?: string | null;
  image?: string | null;
  cachedAt: number;
}

export interface OfflineEventsSnapshot {
  items: CalendarEvent[];
  timeMin: string;
  timeMax: string;
  calendarIds: string[];
  cachedAt: number;
}

export interface OfflineHabitSummarySnapshot {
  summary: HabitSummaryMap;
  start: string;
  end: string;
  cachedAt: number;
}

let cachedSessionRaw: string | null | undefined;
let cachedSessionValue: OfflineSessionSnapshot | null = null;

export function saveOfflineSession(user: {
  email: string;
  name?: string | null;
  image?: string | null;
}): void {
  if (typeof window === "undefined" || !user.email) return;
  try {
    const existing = loadOfflineSession();
    if (
      existing &&
      existing.email === user.email &&
      (existing.name ?? null) === (user.name ?? null) &&
      (existing.image ?? null) === (user.image ?? null)
    ) {
      return;
    }

    const next: OfflineSessionSnapshot = {
      email: user.email,
      name: user.name ?? null,
      image: user.image ?? null,
      cachedAt: Date.now(),
    };
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(SESSION_SNAPSHOT_KEY, serialized);
    cachedSessionRaw = serialized;
    cachedSessionValue = next;
    window.dispatchEvent(new Event(OFFLINE_SESSION_EVENT));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadOfflineSession(): OfflineSessionSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_SNAPSHOT_KEY);
    if (raw === cachedSessionRaw) {
      return cachedSessionValue;
    }

    if (!raw) {
      cachedSessionRaw = raw;
      cachedSessionValue = null;
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<OfflineSessionSnapshot>;
    if (!parsed || typeof parsed.email !== "string" || !parsed.email) {
      cachedSessionRaw = raw;
      cachedSessionValue = null;
      return null;
    }

    const snapshot: OfflineSessionSnapshot = {
      email: parsed.email,
      name: typeof parsed.name === "string" ? parsed.name : null,
      image: typeof parsed.image === "string" ? parsed.image : null,
      cachedAt: typeof parsed.cachedAt === "number" ? parsed.cachedAt : 0,
    };
    cachedSessionRaw = raw;
    cachedSessionValue = snapshot;
    return snapshot;
  } catch {
    return null;
  }
}

export function saveOfflineEvents(
  email: string,
  payload: Omit<OfflineEventsSnapshot, "cachedAt">
): void {
  if (typeof window === "undefined" || !email) return;
  try {
    const snapshot: OfflineEventsSnapshot = {
      ...payload,
      cachedAt: Date.now(),
    };
    window.localStorage.setItem(
      `${EVENTS_KEY_PREFIX}${email}`,
      JSON.stringify(snapshot)
    );
  } catch {
    // Ignore storage errors
  }
}

export function loadOfflineEvents(email: string): OfflineEventsSnapshot | null {
  if (typeof window === "undefined" || !email) return null;
  try {
    const raw = window.localStorage.getItem(`${EVENTS_KEY_PREFIX}${email}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineEventsSnapshot>;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return {
      items: parsed.items,
      timeMin: typeof parsed.timeMin === "string" ? parsed.timeMin : "",
      timeMax: typeof parsed.timeMax === "string" ? parsed.timeMax : "",
      calendarIds: Array.isArray(parsed.calendarIds) ? parsed.calendarIds : [],
      cachedAt: typeof parsed.cachedAt === "number" ? parsed.cachedAt : 0,
    };
  } catch {
    return null;
  }
}

export function saveOfflineCalendarList(
  email: string,
  items: CalendarListEntry[]
): void {
  if (typeof window === "undefined" || !email) return;
  try {
    window.localStorage.setItem(
      `${CALENDAR_LIST_KEY_PREFIX}${email}`,
      JSON.stringify(items)
    );
  } catch {
    // Ignore storage errors
  }
}

export function loadOfflineCalendarList(
  email: string
): CalendarListEntry[] | null {
  if (typeof window === "undefined" || !email) return null;
  try {
    const raw = window.localStorage.getItem(
      `${CALENDAR_LIST_KEY_PREFIX}${email}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CalendarListEntry[]) : null;
  } catch {
    return null;
  }
}

export function saveOfflineHabitSummary(
  email: string,
  payload: Omit<OfflineHabitSummarySnapshot, "cachedAt">
): void {
  if (typeof window === "undefined" || !email) return;
  try {
    const snapshot: OfflineHabitSummarySnapshot = {
      ...payload,
      cachedAt: Date.now(),
    };
    window.localStorage.setItem(
      `${HABIT_SUMMARY_KEY_PREFIX}${email}`,
      JSON.stringify(snapshot)
    );
  } catch {
    // Ignore storage errors
  }
}

export function loadOfflineHabitSummary(
  email: string
): OfflineHabitSummarySnapshot | null {
  if (typeof window === "undefined" || !email) return null;
  try {
    const raw = window.localStorage.getItem(
      `${HABIT_SUMMARY_KEY_PREFIX}${email}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineHabitSummarySnapshot>;
    if (!parsed || typeof parsed.summary !== "object" || !parsed.summary) {
      return null;
    }
    return {
      summary: parsed.summary as HabitSummaryMap,
      start: typeof parsed.start === "string" ? parsed.start : "",
      end: typeof parsed.end === "string" ? parsed.end : "",
      cachedAt: typeof parsed.cachedAt === "number" ? parsed.cachedAt : 0,
    };
  } catch {
    return null;
  }
}

export function purgeAllOfflineSnapshots(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_SNAPSHOT_KEY);
    cachedSessionRaw = null;
    cachedSessionValue = null;

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith(EVENTS_KEY_PREFIX) ||
          key.startsWith(CALENDAR_LIST_KEY_PREFIX) ||
          key.startsWith(HABIT_SUMMARY_KEY_PREFIX))
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
    window.dispatchEvent(new Event(OFFLINE_SESSION_EVENT));
  } catch {
    // Ignore storage errors
  }
}
