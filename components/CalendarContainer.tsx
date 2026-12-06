"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { format, addMonths, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { useCalendarEvents, useCalendarList, useNotionHabitSummary } from "@/hooks/useCalendar";
import FilterCategories from "./FilterCategories";
import MonthCalendar from "./MonthCalendar";
import BottomSheet from "./BottomSheet";
import CalendarSelectorSheet from "./CalendarSelectorSheet";
import { APP_VERSION } from "@/config";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useCategories } from "@/hooks/useCategories";
import { ALL_CATEGORY_ID } from "@/types/category";

export default function CalendarContainer() {
  const isOnline = useNetworkStatus();
  const { visibleCategories, visibleKeywordCategories } = useCategories();
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY_ID);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [scrollResetKey, setScrollResetKey] = useState(0);
  
  // State for selected calendars
  const [selectedCalendars, setSelectedCalendars] = useState<string[]>(["primary"]);
  const [starredCalendarId, setStarredCalendarId] = useState<string | null>(null);
  const [isCalendarSelectorOpen, setIsCalendarSelectorOpen] = useState(false);
  
  // Custom resize state
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startY = useRef(0);
  const currentOffset = useRef(0);
  
  const { data: session, status } = useSession();

  // Load saved calendars when session is available
  useEffect(() => {
    if (session?.user?.email) {
      const saved = localStorage.getItem(`selectedCalendars_${session.user.email}`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setTimeout(() => setSelectedCalendars(parsed), 0);
          }
          const savedStarred = localStorage.getItem(`starredCalendar_${session.user.email}`);
          if (savedStarred) {
            setTimeout(() => setStarredCalendarId(savedStarred), 0);
          }
        } catch {}
      }
    }
  }, [session?.user?.email]);

  const { data: calendars } = useCalendarList();

  // Fetch events for the previous, current, and next month (3-month continuous grid)
  const timeMin = startOfMonth(subMonths(currentDate, 1)).toISOString();
  const timeMax = endOfMonth(addMonths(currentDate, 1)).toISOString();
  
  const { data: events, isLoading, isFetching, refetch } = useCalendarEvents(timeMin, timeMax, selectedCalendars);

  // Background fetch for Notion habit summary across the 3-month interval
  const startStr = format(startOfMonth(subMonths(currentDate, 1)), "yyyy-MM-dd");
  const endStr = format(endOfMonth(addMonths(currentDate, 1)), "yyyy-MM-dd");
  const { data: habitSummary } = useNotionHabitSummary(startStr, endStr);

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
    setSelectedCalendars(prev => {
      let next;
      if (prev.includes(calId)) {
        // Prevent deselecting if it's the only one left
        if (prev.length === 1) return prev;
        next = prev.filter(id => id !== calId);
      } else {
        next = [...prev, calId];
      }
      
      // Save to localStorage using user's email as key
      if (session?.user?.email) {
        localStorage.setItem(`selectedCalendars_${session.user.email}`, JSON.stringify(next));
      }
      
      return next;
    });
  };

  const handleToggleStarredCalendar = (calendarId: string) => {
    setStarredCalendarId(prev => {
      const next = prev === calendarId ? null : calendarId;
      if (session?.user?.email) {
        if (next) localStorage.setItem(`starredCalendar_${session.user.email}`, next);
        else localStorage.removeItem(`starredCalendar_${session.user.email}`);
      }
      return next;
    });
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
          isOffline={!isOnline}
          isAuthenticated={status === "authenticated"}
        />

        <CalendarSelectorSheet
          isOpen={isCalendarSelectorOpen}
          onClose={() => setIsCalendarSelectorOpen(false)}
          selectedCalendars={selectedCalendars}
          onToggleCalendar={handleToggleCalendar}
          starredCalendarId={starredCalendarId}
          onToggleStar={handleToggleStarredCalendar}
        />
      </div>
    </>
  );
}

