"use client";

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { format, addMonths, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { useCalendarEvents, useCalendarList, useNotionHabitSummary } from "@/hooks/useCalendar";
import FilterCategories from "./FilterCategories";
import MonthCalendar from "./MonthCalendar";
import BottomSheet from "./BottomSheet";

const CalendarSelectorSheet = dynamic(
  () => import("./CalendarSelectorSheet"),
  { ssr: false }
);
import { APP_VERSION } from "@/config";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useCategories } from "@/hooks/useCategories";
import { useEffectiveUser } from "@/hooks/useEffectiveUser";
import { ALL_CATEGORY_ID } from "@/types/category";

const CALENDAR_PREFS_EVENT = "calendar_prefs_change";
const DEFAULT_SELECTED_CALENDARS: string[] = ["primary"];
const selectedCalCache = new Map<string, { raw: string | null; value: string[] }>();

function readSelectedCalendars(email: string | null): string[] {
  if (typeof window === "undefined" || !email) {
    return DEFAULT_SELECTED_CALENDARS;
  }
  const key = `selectedCalendars_${email}`;
  const raw = window.localStorage.getItem(key);
  const cached = selectedCalCache.get(key);
  if (cached && cached.raw === raw) {
    return cached.value;
  }
  let value = DEFAULT_SELECTED_CALENDARS;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        value = parsed;
      }
    } catch {
      value = DEFAULT_SELECTED_CALENDARS;
    }
  }
  selectedCalCache.set(key, { raw, value });
  return value;
}

function readStarredCalendar(email: string | null): string | null {
  if (typeof window === "undefined" || !email) return null;
  return window.localStorage.getItem(`starredCalendar_${email}`);
}

export default function CalendarContainer() {
  const isOnline = useNetworkStatus();
  const { email, hasEffectiveSession } = useEffectiveUser();
  const { visibleCategories, visibleKeywordCategories } = useCategories();
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY_ID);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [scrollResetKey, setScrollResetKey] = useState(0);
  const [isCalendarSelectorOpen, setIsCalendarSelectorOpen] = useState(false);
  
  // Custom resize state
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startY = useRef(0);
  const currentOffset = useRef(0);

  const subscribePrefs = useCallback((onStoreChange: () => void) => {
    if (typeof window === "undefined") return () => {};
    const handleChange = () => onStoreChange();
    window.addEventListener(CALENDAR_PREFS_EVENT, handleChange);
    window.addEventListener("storage", handleChange);
    return () => {
      window.removeEventListener(CALENDAR_PREFS_EVENT, handleChange);
      window.removeEventListener("storage", handleChange);
    };
  }, []);

  const selectedCalendars = useSyncExternalStore(
    subscribePrefs,
    () => readSelectedCalendars(email),
    () => DEFAULT_SELECTED_CALENDARS
  );

  const starredCalendarId = useSyncExternalStore(
    subscribePrefs,
    () => readStarredCalendar(email),
    () => null
  );

  const { data: calendars } = useCalendarList();

  // Fetch events for the previous, current, and next month (3-month continuous grid)
  const timeMin = startOfMonth(subMonths(currentDate, 1)).toISOString();
  const timeMax = endOfMonth(addMonths(currentDate, 1)).toISOString();
  
  const { data: events, isLoading, isFetching, refetch } = useCalendarEvents(timeMin, timeMax, selectedCalendars);

  // Background fetch for Notion habit summary across the 3-month interval
  const startStr = format(startOfMonth(subMonths(currentDate, 1)), "yyyy-MM-dd");
  const endStr = format(endOfMonth(addMonths(currentDate, 1)), "yyyy-MM-dd");
  const { data: habitSummary, refetch: refetchHabitSummary } = useNotionHabitSummary(startStr, endStr);

  const effectiveSelectedCategory =
    selectedCategory === ALL_CATEGORY_ID ||
    visibleCategories.some((c) => c.id === selectedCategory)
      ? selectedCategory
      : ALL_CATEGORY_ID;

  useEffect(() => {
    if (
      selectedCategory !== ALL_CATEGORY_ID &&
      !visibleCategories.some((c) => c.id === selectedCategory)
    ) {
      const timer = setTimeout(() => setSelectedCategory(ALL_CATEGORY_ID), 0);
      return () => clearTimeout(timer);
    }
  }, [selectedCategory, visibleCategories]);

  useEffect(() => {
    const handleOpenCalendarSelector = () => setIsCalendarSelectorOpen(true);
    window.addEventListener("openCalendarSelector", handleOpenCalendarSelector);
    return () => window.removeEventListener("openCalendarSelector", handleOpenCalendarSelector);
  }, []);

  const handlePrevMonth = () => { if (isOnline) setCurrentDate(subMonths(currentDate, 1)); };
  const handleNextMonth = () => { if (isOnline) setCurrentDate(addMonths(currentDate, 1)); };

  const handleResetToToday = () => {
    if (isOnline) {
      const now = new Date();
      setCurrentDate(now);
      setSelectedDate(now);
      setIsMobileSheetOpen(false);
    }
    setScrollResetKey((k) => k + 1);
  };

  const handleToggleCalendar = (calId: string) => {
    const prev = readSelectedCalendars(email);
    let next: string[];
    if (prev.includes(calId)) {
      if (prev.length === 1) return;
      next = prev.filter((id) => id !== calId);
    } else {
      next = [...prev, calId];
    }

    if (email && typeof window !== "undefined") {
      const key = `selectedCalendars_${email}`;
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(key, serialized);
      selectedCalCache.set(key, { raw: serialized, value: next });
      window.dispatchEvent(new Event(CALENDAR_PREFS_EVENT));
    }
  };

  const handleToggleStarredCalendar = (calendarId: string) => {
    const prev = readStarredCalendar(email);
    const next = prev === calendarId ? null : calendarId;
    if (email && typeof window !== "undefined") {
      const key = `starredCalendar_${email}`;
      if (next) window.localStorage.setItem(key, next);
      else window.localStorage.removeItem(key);
      window.dispatchEvent(new Event(CALENDAR_PREFS_EVENT));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    startY.current = e.clientY;
    currentOffset.current = dragOffset;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const diff = e.clientY - startY.current;
    setDragOffset(currentOffset.current + diff);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <>
      <div className="flex flex-col md:flex-row w-full flex-1 items-stretch min-h-0">
        <div 
          className="w-full md:flex-1 flex flex-col relative min-h-[400px] shrink-0 overflow-hidden border-b border-outline-variant/50 bg-background"
          style={{ height: `calc(85dvh + ${dragOffset}px)` }}
        >
          <div className="px-margin-mobile pt-2 pb-1 border-b border-outline-variant/50">
            <FilterCategories 
              selected={effectiveSelectedCategory} 
              categories={visibleCategories}
              onSelect={(cat) => {
                setSelectedCategory(cat);
                if (cat === ALL_CATEGORY_ID) {
                  handleResetToToday();
                }
              }} 
              onRefetch={() => {
                refetch();
                refetchHabitSummary();
                handleResetToToday();
              }}
            />
          </div>
          <MonthCalendar 
            currentDate={currentDate}
            selectedDate={selectedDate}
            onDateSelect={(date) => {
              setSelectedDate(date);
              setIsMobileSheetOpen(true);
            }}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            onTitleClick={handleResetToToday}
            scrollResetKey={scrollResetKey}
            events={events || []}
            isLoading={isLoading || isFetching}
            selectedCategory={effectiveSelectedCategory}
            categories={visibleCategories}
            keywordCategories={visibleKeywordCategories}
            habitSummary={habitSummary}
            isOffline={!isOnline}
            starredCalendarId={starredCalendarId}
            isMobileSheetOpen={isMobileSheetOpen}
          />
          <div 
            className="w-full h-10 flex items-center justify-center cursor-row-resize touch-none group relative shrink-0"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <div className={`w-16 h-1.5 rounded-full transition-colors ${isDragging ? 'bg-primary' : 'bg-outline-variant/40 group-hover:bg-primary/50'}`} />
            <div className="absolute right-margin-mobile text-[10px] text-outline-variant pointer-events-none">
              {APP_VERSION}
            </div>
          </div>
        </div>
        
        <BottomSheet 
          selectedDate={selectedDate} 
          isOpen={isMobileSheetOpen} 
          onClose={() => setIsMobileSheetOpen(false)} 
          events={events || []}
          selectedCategory={effectiveSelectedCategory}
          categories={visibleCategories}
          keywordCategories={visibleKeywordCategories}
          calendars={calendars || []}
          selectedCalendars={selectedCalendars}
          starredCalendarId={starredCalendarId}
          habitSummary={habitSummary}
          isOffline={!isOnline}
          isAuthenticated={hasEffectiveSession}
        />

        {isCalendarSelectorOpen && (
          <CalendarSelectorSheet
            isOpen={isCalendarSelectorOpen}
            onClose={() => setIsCalendarSelectorOpen(false)}
            selectedCalendars={selectedCalendars}
            onToggleCalendar={handleToggleCalendar}
            starredCalendarId={starredCalendarId}
            onToggleStar={handleToggleStarredCalendar}
          />
        )}
      </div>
    </>
  );
}

