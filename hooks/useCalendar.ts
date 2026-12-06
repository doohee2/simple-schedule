import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchWithSessionRetry } from "@/lib/fetchWithSessionRetry";
import { useEffectiveUser } from "@/hooks/useEffectiveUser";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import {
  loadOfflineCalendarList,
  loadOfflineEvents,
  loadOfflineHabitSummary,
  saveOfflineCalendarList,
  saveOfflineEvents,
  saveOfflineHabitSummary,
} from "@/lib/offlineCache";

export interface CalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: {
    dateTime?: string;
    date?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
  };
  isHoliday?: boolean;
  calendarId?: string;
  recurrence?: string[];
  recurringEventId?: string;
}

export interface CalendarListEntry {
  id: string;
  summary: string;
  description?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  primary?: boolean;
  accessRole?: string;
}

export const useCalendarList = () => {
  const { email, isAuthenticated, hasEffectiveSession } = useEffectiveUser();
  const isOnline = useNetworkStatus();
  const cached = email ? loadOfflineCalendarList(email) : null;

  const query = useQuery({
    queryKey: ["calendar-list", email],
    queryFn: async () => {
      const localCached = email ? loadOfflineCalendarList(email) : null;
      if (!isOnline || !isAuthenticated) {
        return localCached ?? [];
      }

      try {
        const res = await fetchWithSessionRetry("/api/calendars");
        if (!res.ok) {
          if (res.status === 401) {
            throw new Error("Unauthorized");
          }
          if (localCached) return localCached;
          throw new Error("Failed to fetch calendars");
        }
        const data = await res.json();
        const items = (data.items || []) as CalendarListEntry[];
        if (email) {
          saveOfflineCalendarList(email, items);
        }
        return items;
      } catch (err) {
        if (localCached && typeof window !== "undefined" && !navigator.onLine) {
          return localCached;
        }
        throw err;
      }
    },
    placeholderData: () =>
      email ? loadOfflineCalendarList(email) ?? undefined : undefined,
    enabled:
      (isAuthenticated || (!isOnline && hasEffectiveSession)) && Boolean(email),
    staleTime: 1000 * 60 * 30,
    retry: false,
  });

  return {
    ...query,
    data: query.data ?? cached ?? undefined,
  };
};

export const useCalendarEvents = (
  timeMin?: string,
  timeMax?: string,
  calendarIds?: string[],
  enabledOverride: boolean = true
) => {
  const { email, isAuthenticated, hasEffectiveSession } = useEffectiveUser();
  const isOnline = useNetworkStatus();
  const cached = email ? loadOfflineEvents(email)?.items : undefined;

  const query = useQuery({
    queryKey: ["calendar-events", email, timeMin, timeMax, calendarIds],
    queryFn: async () => {
      const localCached = email ? loadOfflineEvents(email) : null;
      if (!isOnline || !isAuthenticated) {
        return localCached?.items ?? [];
      }

      let url = "/api/calendar";
      const params = new URLSearchParams();
      if (timeMin) params.append("timeMin", timeMin);
      if (timeMax) params.append("timeMax", timeMax);
      if (calendarIds && calendarIds.length > 0) {
        params.append("calendarIds", calendarIds.join(","));
      }
      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      try {
        const res = await fetchWithSessionRetry(url);
        if (!res.ok) {
          if (res.status === 401) {
            throw new Error("Unauthorized");
          }
          if (localCached) return localCached.items;
          throw new Error("Failed to fetch events");
        }
        const data = await res.json();
        const items = (data.items || []) as CalendarEvent[];
        if (email) {
          saveOfflineEvents(email, {
            items,
            timeMin: timeMin || "",
            timeMax: timeMax || "",
            calendarIds: calendarIds || [],
          });
        }
        return items;
      } catch (err) {
        if (localCached && typeof window !== "undefined" && !navigator.onLine) {
          return localCached.items;
        }
        throw err;
      }
    },
    placeholderData: () =>
      email ? loadOfflineEvents(email)?.items : undefined,
    enabled:
      (isAuthenticated || (!isOnline && hasEffectiveSession)) &&
      Boolean(email) &&
      enabledOverride,
    retry: false,
  });

  return {
    ...query,
    data: query.data ?? cached,
  };
};

export const useAddCalendarEvent = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (event: Partial<CalendarEvent>) => {
      const res = await fetchWithSessionRetry("/api/calendar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
      });

      if (!res.ok) {
        throw new Error("Failed to add event");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
    },
  });
};

export const useUpdateCalendarEvent = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      eventId,
      event,
    }: {
      eventId: string;
      event: Partial<CalendarEvent>;
    }) => {
      const res = await fetchWithSessionRetry(`/api/calendar/${eventId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
      });

      if (!res.ok) {
        throw new Error("Failed to update event");
      }
      return res.json();
    },
    onMutate: async ({ eventId, event }) => {
      await queryClient.cancelQueries({ queryKey: ["calendar-events"] });

      const previousQueries = queryClient.getQueriesData({
        queryKey: ["calendar-events"],
      });

      queryClient.setQueriesData(
        { queryKey: ["calendar-events"] },
        (old: CalendarEvent[] | undefined) => {
          if (!old) return old;
          return old.map((e) => (e.id === eventId ? { ...e, ...event } : e));
        }
      );

      return { previousQueries };
    },
    onError: (err, newEvent, context) => {
      if (context?.previousQueries) {
        context.previousQueries.forEach(([queryKey, data]) => {
          queryClient.setQueryData(queryKey, data);
        });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
    },
  });
};

export const useDeleteCalendarEvent = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (eventId: string) => {
      const res = await fetchWithSessionRetry(`/api/calendar/${eventId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        throw new Error("Failed to delete event");
      }
      return res.json();
    },
    onMutate: async (eventId) => {
      await queryClient.cancelQueries({ queryKey: ["calendar-events"] });

      const previousQueries = queryClient.getQueriesData({
        queryKey: ["calendar-events"],
      });

      queryClient.setQueriesData(
        { queryKey: ["calendar-events"] },
        (old: CalendarEvent[] | undefined) => {
          if (!old) return old;
          return old.filter((e) => e.id !== eventId);
        }
      );

      return { previousQueries };
    },
    onError: (err, eventId, context) => {
      if (context?.previousQueries) {
        context.previousQueries.forEach(([queryKey, data]) => {
          queryClient.setQueryData(queryKey, data);
        });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
    },
  });
};

export interface HabitSummaryProperty {
  id?: string;
  name: string;
  type: string;
  value?: unknown;
  options?: { id: string; name: string; color?: string }[];
}

export interface HabitSummary {
  total: number;
  checked: number;
  completed: boolean;
  data?: {
    found: boolean;
    configured: boolean;
    pageId?: string | null;
    url?: string | null;
    properties?: HabitSummaryProperty[];
  };
}

export type HabitSummaryMap = Record<string, HabitSummary>;

export const useNotionHabitSummary = (start?: string, end?: string) => {
  const { email, isAuthenticated, hasEffectiveSession } = useEffectiveUser();
  const isOnline = useNetworkStatus();
  const cached = email ? loadOfflineHabitSummary(email)?.summary : undefined;

  const query = useQuery({
    queryKey: ["notion-habits-summary", email, start, end],
    queryFn: async () => {
      const localCached = email ? loadOfflineHabitSummary(email) : null;
      if (!start || !end) return localCached?.summary ?? {};
      if (!isOnline || !isAuthenticated) {
        return localCached?.summary ?? {};
      }

      try {
        const res = await fetchWithSessionRetry(
          `/api/notion/habits/summary?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
        );
        if (!res.ok) {
          if (localCached) return localCached.summary;
          throw new Error("Failed to fetch habit summary");
        }
        const data = await res.json();
        const summary = (data.summary || {}) as HabitSummaryMap;
        if (email) {
          saveOfflineHabitSummary(email, { summary, start, end });
        }
        return summary;
      } catch (err) {
        if (localCached && typeof window !== "undefined" && !navigator.onLine) {
          return localCached.summary;
        }
        throw err;
      }
    },
    placeholderData: () =>
      email ? loadOfflineHabitSummary(email)?.summary : undefined,
    enabled:
      (isAuthenticated || (!isOnline && hasEffectiveSession)) &&
      Boolean(email) &&
      Boolean(start) &&
      Boolean(end),
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  return {
    ...query,
    data: query.data ?? cached,
  };
};
