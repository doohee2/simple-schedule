"use client";

import { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  format,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isBefore,
  startOfDay,
  startOfMonth,
  endOfMonth,
  parseISO,
  addMonths,
  subMonths,
  addDays,
} from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarEvent, HabitSummaryMap } from "@/hooks/useCalendar";
import {
  ALL_CATEGORY_ID,
  CustomCategory,
  escapeRegExp,
  findMatchingCategory,
  getCategoryColorStyle,
  matchesCategoryKeywords,
} from "@/types/category";

const QuotesModal = dynamic(() => import("./QuotesModal"), { ssr: false });
const EMPTY_EVENTS: CalendarEvent[] = [];

function indexEventsByDate(
  eventList: CalendarEvent[],
  rangeStart: Date,
  rangeEnd: Date
): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>();
  const startLimit = startOfDay(rangeStart);
  const endLimit = startOfDay(rangeEnd);

  for (const e of eventList) {
    let firstDay: Date;
    let lastDay: Date;

    if (e.start.date && e.end?.date) {
      firstDay = startOfDay(parseISO(e.start.date));
      lastDay = addDays(startOfDay(parseISO(e.end.date)), -1);
    } else if (e.start.dateTime && e.end?.dateTime) {
      const start = parseISO(e.start.dateTime);
      const end = parseISO(e.end.dateTime);
      firstDay = startOfDay(start);
      lastDay =
        start.getTime() === end.getTime()
          ? firstDay
          : startOfDay(new Date(end.getTime() - 1));
    } else if (e.start.dateTime) {
      firstDay = startOfDay(parseISO(e.start.dateTime));
      lastDay = firstDay;
    } else if (e.start.date) {
      firstDay = startOfDay(parseISO(e.start.date));
      lastDay = firstDay;
    } else {
      continue;
    }

    if (Number.isNaN(firstDay.getTime()) || Number.isNaN(lastDay.getTime())) {
      continue;
    }

    const clampedStart = firstDay < startLimit ? startLimit : firstDay;
    const clampedEnd = lastDay > endLimit ? endLimit : lastDay;
    if (clampedStart > clampedEnd) continue;

    for (let cur = clampedStart; cur <= clampedEnd; cur = addDays(cur, 1)) {
      const key = format(cur, "yyyy-MM-dd");
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(e);
      } else {
        map.set(key, [e]);
      }
    }
  }

  return map;
}

interface MonthCalendarProps {
  currentDate: Date;
  selectedDate: Date | null;
  onDateSelect: (date: Date) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onTitleClick?: () => void;
  scrollResetKey?: number;
  events: CalendarEvent[];
  isLoading: boolean;
  selectedCategory: string;
  categories: CustomCategory[];
  keywordCategories: CustomCategory[];
  habitSummary?: HabitSummaryMap;
  isOffline?: boolean;
  starredCalendarId?: string | null;
  isMobileSheetOpen?: boolean;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

type BorderStyle = "dashed" | "half-dashed" | "solid";

function HabitBox({ borderStyle, className = "" }: { borderStyle: BorderStyle; className?: string }) {
  if (borderStyle === "dashed") {
    return <rect x="2.5" y="3.5" width="11" height="11" rx="2" strokeWidth="1.35" strokeDasharray="2 1.5" className={className} />;
  }
  if (borderStyle === "half-dashed") {
    return (
      <>
        {/* Top and Left: Dashed */}
        <path d="M 2.5 12.5 L 2.5 5.5 A 2 2 0 0 1 4.5 3.5 L 11.5 3.5 A 2 2 0 0 1 13.5 5.5" strokeWidth="1.35" strokeDasharray="2 1.5" fill="none" stroke="currentColor" className={className} />
        {/* Right and Bottom: Solid */}
        <path d="M 13.5 5.5 L 13.5 12.5 A 2 2 0 0 1 11.5 14.5 L 4.5 14.5 A 2 2 0 0 1 2.5 12.5" strokeWidth="1.35" fill="none" stroke="currentColor" className={className} />
      </>
    );
  }
  return <rect x="2.5" y="3.5" width="11" height="11" rx="2" strokeWidth="1.35" className={className} />;
}

function HabitProgressIcon({ checked, total, borderStyle = "solid" }: { checked: number; total: number; borderStyle?: BorderStyle }) {
  const ratio = total > 0 ? checked / total : 0;

  if (ratio === 0) {
    return (
      <svg viewBox="0 0 16 16" className="w-[19px] h-[19px] text-on-surface-variant/65 shrink-0 select-none" fill="none" stroke="currentColor">
        <title>{`노션 습관 미완료 (${checked}/${total})`}</title>
        <HabitBox borderStyle={borderStyle} />
      </svg>
    );
  }

  if (ratio < 0.5) {
    return (
      <svg viewBox="0 0 16 16" className="w-[19px] h-[19px] text-on-surface-variant/75 shrink-0 select-none" fill="none" stroke="currentColor">
        <title>{`노션 습관 진행 중 (${checked}/${total})`}</title>
        <HabitBox borderStyle={borderStyle} />
        <path d="M 6.2 9.4 L 7.4 10.6 L 9.7 8.0" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (ratio < 1) {
    return (
      <svg viewBox="0 0 16 16" className="w-[19px] h-[19px] text-on-surface-variant/85 shrink-0 select-none" fill="none" stroke="currentColor">
        <title>{`노션 습관 과반 달성 (${checked}/${total})`}</title>
        <HabitBox borderStyle={borderStyle} />
        <path d="M 5.5 9.3 L 7.3 11.1 L 10.5 7.6" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // 100% (ratio >= 1) - 상자를 살짝 넘어서는 체크
  return (
    <svg viewBox="0 0 16 16" className="w-[19px] h-[19px] text-on-surface-variant/95 shrink-0 select-none" fill="none" stroke="currentColor">
      <title>{`노션 습관 완료 (${checked}/${total})`}</title>
      <HabitBox borderStyle={borderStyle} className="opacity-80" />
      <path d="M 4.0 9.5 L 7.2 12.5 L 15.2 3.2" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function MonthCalendar({
  currentDate,
  selectedDate,
  onDateSelect,
  onPrevMonth,
  onNextMonth,
  onTitleClick,
  scrollResetKey = 0,
  events,
  isLoading,
  selectedCategory,
  categories,
  keywordCategories,
  habitSummary,
  isOffline = false,
  starredCalendarId,
  isMobileSheetOpen = false,
}: MonthCalendarProps) {
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [isQuotesOpen, setIsQuotesOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const currentMonthStartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOpenQuotes = () => setIsQuotesOpen(true);
    window.addEventListener("open-quotes-modal", handleOpenQuotes);
    return () => window.removeEventListener("open-quotes-modal", handleOpenQuotes);
  }, []);

  useEffect(() => {
    // Open QuotesModal on initial load if user hasn't opted out (once per session)
    if (!sessionStorage.getItem("has_seen_quotes")) {
      const showOnStartup = localStorage.getItem("show_quotes_on_startup") !== "false";
      if (showOnStartup) {
        setIsQuotesOpen(true);
      }
      sessionStorage.setItem("has_seen_quotes", "true");
    }
  }, []);

  useEffect(() => {
    const updateFontSize = () => {
      const saved = localStorage.getItem("calendar_font_size") as "sm" | "md" | "lg";
      if (saved && ["sm", "md", "lg"].includes(saved)) {
        setFontSize(saved);
      } else {
        setFontSize("md");
      }
    };

    updateFontSize();
    window.addEventListener("calendar_font_size_change", updateFontSize);
    window.addEventListener("storage", updateFontSize);
    return () => {
      window.removeEventListener("calendar_font_size_change", updateFontSize);
      window.removeEventListener("storage", updateFontSize);
    };
  }, []);

  const eventFontSizeClass = fontSize === "sm" ? "text-[9px]" : fontSize === "lg" ? "text-[12px]" : "text-[11px]";
  const maxEventsCount = fontSize === "sm" ? 5 : 4;

  const titleText = format(currentDate, "yyyy년 M월", { locale: ko });
  const currentYearMonthKey = format(currentDate, "yyyy-MM");

  useIsomorphicLayoutEffect(() => {
    const scrollToCurrentMonth = () => {
      const container = scrollContainerRef.current;
      const target = currentMonthStartRef.current;
      if (!container || !target) return;
      const STICKY_HEADER_HEIGHT = 28;
      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const nextTop =
        targetRect.top -
        containerRect.top +
        container.scrollTop -
        STICKY_HEADER_HEIGHT;
      container.scrollTop = Math.max(0, Math.round(nextTop));
    };

    scrollToCurrentMonth();
    const rafId = window.requestAnimationFrame(scrollToCurrentMonth);
    return () => window.cancelAnimationFrame(rafId);
  }, [currentYearMonthKey, scrollResetKey]);

  const today = startOfDay(new Date());

  const {
    prevMonthStart,
    currentMonthStart,
    nextMonthStart,
    days,
    startDate,
    endDate,
  } = useMemo(() => {
    const [yrStr, moStr] = currentYearMonthKey.split("-");
    const baseDate = new Date(Number(yrStr), Number(moStr) - 1, 1);
    const pMonth = subMonths(baseDate, 1);
    const nMonth = addMonths(baseDate, 1);
    const pStart = startOfDay(startOfMonth(pMonth));
    const cStart = startOfDay(startOfMonth(baseDate));
    const nStart = startOfDay(startOfMonth(nMonth));
    const nEnd = startOfDay(endOfMonth(nMonth));
    const gStart = startOfWeek(pStart);
    const gEnd = endOfWeek(nEnd);
    return {
      prevMonthStart: pStart,
      currentMonthStart: cStart,
      nextMonthStart: nStart,
      startDate: gStart,
      endDate: gEnd,
      days: eachDayOfInterval({ start: gStart, end: gEnd }),
    };
  }, [currentYearMonthKey]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategory) || null,
    [categories, selectedCategory]
  );

  const holidaysByDate = useMemo(() => {
    const holidays = events.filter((e) => e.isHoliday);
    return indexEventsByDate(holidays, startDate, endDate);
  }, [events, startDate, endDate]);

  const eventsByDate = useMemo(() => {
    const filteredEvents = events.filter((event) => {
      if (event.isHoliday) return false;
      if (selectedCategory === ALL_CATEGORY_ID || !activeCategory) return true;
      if (activeCategory.kind === "starred") {
        return event.calendarId === starredCalendarId;
      }
      const textToSearch = (event.summary || "") + " " + (event.description || "");
      return matchesCategoryKeywords(textToSearch, activeCategory);
    });
    return indexEventsByDate(filteredEvents, startDate, endDate);
  }, [events, selectedCategory, activeCategory, starredCalendarId, startDate, endDate]);

  // Pre-compute keyword badge lookup and inline regex (longest keywords first)
  const { keywordBadgeMap, inlineKeywordRegex } = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of keywordCategories) {
      const badgeClass = getCategoryColorStyle(cat.color).inlineBadge;
      for (const kw of cat.keywords) {
        const lower = kw.trim().toLowerCase();
        if (lower && !map.has(lower)) {
          map.set(lower, badgeClass);
        }
      }
    }
    const sorted = Array.from(map.keys()).sort((a, b) => b.length - a.length);
    const regex =
      sorted.length > 0
        ? new RegExp(`(${sorted.map(escapeRegExp).join("|")})`, "gi")
        : null;
    return { keywordBadgeMap: map, inlineKeywordRegex: regex };
  }, [keywordCategories]);

  return (
    <section className="flex-1 flex flex-col min-h-0">
      <div className="flex justify-between items-center mt-2 mb-0.5 px-margin-mobile shrink-0">
        <div className="flex items-center space-x-1.5">
          <h2 className="text-base font-bold text-on-surface flex items-center leading-none tracking-tight mt-[2px]">
            <button
              type="button"
              onClick={onTitleClick}
              title={isOffline ? "현재 기준 월 시작으로 이동" : "오늘(이번 달)로 이동"}
              className="hover:text-primary transition-colors active:scale-95 text-left"
            >
              {titleText}
            </button>
            {isLoading && <span className="material-symbols-outlined animate-spin text-sm text-outline ml-2">refresh</span>}
          </h2>
          <button 
            onClick={() => setIsQuotesOpen(true)}
            className="flex items-center justify-center w-7 h-7 text-outline hover:text-on-surface hover:bg-surface-variant rounded-full transition-colors"
            title="오늘의 명언 보기"
          >
            <span className="material-symbols-outlined text-[18px]">lightbulb</span>
          </button>
        </div>
        <div className="flex items-center space-x-2">
          <button 
            onClick={onPrevMonth} 
            disabled={isOffline}
            title={isOffline ? "오프라인 모드에서는 달력을 이동할 수 없습니다." : "이전 달"}
            className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${isOffline ? "text-outline/30 cursor-not-allowed" : "text-outline hover:bg-surface-variant"}`}
          >
            <span className="material-symbols-outlined text-[20px]">chevron_left</span>
          </button>
          <button 
            onClick={onNextMonth} 
            disabled={isOffline}
            title={isOffline ? "오프라인 모드에서는 달력을 이동할 수 없습니다." : "다음 달"}
            className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${isOffline ? "text-outline/30 cursor-not-allowed" : "text-outline hover:bg-surface-variant"}`}
          >
            <span className="material-symbols-outlined text-[20px]">chevron_right</span>
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col border-t border-b border-outline-variant bg-surface transition-opacity duration-300 min-h-0">
        <div
          ref={scrollContainerRef}
          className={`flex-1 overflow-y-auto [container-type:size] ${isLoading ? 'opacity-50' : 'opacity-100'}`}
        >
          <div className="h-[28px] grid grid-cols-7 border-b border-outline-variant bg-surface-container-low shrink-0 sticky top-0 z-30 items-center">
            <div className="text-right pr-1.5 font-label-caps text-[11px] tracking-wide text-error">일</div>
            <div className="text-right pr-1.5 font-label-caps text-[11px] tracking-wide text-on-surface-variant">월</div>
            <div className="text-right pr-1.5 font-label-caps text-[11px] tracking-wide text-on-surface-variant">화</div>
            <div className="text-right pr-1.5 font-label-caps text-[11px] tracking-wide text-on-surface-variant">수</div>
            <div className="text-right pr-1.5 font-label-caps text-[11px] tracking-wide text-on-surface-variant">목</div>
            <div className="text-right pr-1.5 font-label-caps text-[11px] tracking-wide text-on-surface-variant">금</div>
            <div className="text-right pr-1.5 font-label-caps text-[11px] tracking-wide text-on-surface-variant">토</div>
          </div>
          <div className="flex flex-col">
            <div className="grid grid-cols-7 auto-rows-[calc((100cqh-28px)/5)]">
              {(() => {
                const isInRange = (d: Date) =>
                  isSameMonth(d, prevMonthStart) ||
                  isSameMonth(d, currentMonthStart) ||
                  isSameMonth(d, nextMonthStart);

                return days.map((day, idx) => {
                  const dateKey = format(day, "yyyy-MM-dd");
                  const isSelected = selectedDate ? isSameDay(day, selectedDate) : false;
                  const isInDisplayRange = isInRange(day);
                  const isCurrentMonthFirstDay = isSameDay(day, currentMonthStart);
                  const isPast = isBefore(day, today);
                  const isTodayDay = isSameDay(day, today);
                  const isWeekend = idx % 7 === 0 || idx % 7 === 6;
                  const displayDayFormat = day.getDate() === 1 ? "M.d" : "d";

                  // O(1) lookups from pre-indexed date maps
                  const dayHolidays = holidaysByDate.get(dateKey) ?? EMPTY_EVENTS;
                  const isHoliday = dayHolidays.length > 0;
                  const isRedDay = idx % 7 === 0 || isHoliday;

                  const dayEvents = eventsByDate.get(dateKey) ?? EMPTY_EVENTS;

                  // 카테고리 분류 및 제목 추출
                  const displayItems: Array<{ id: string; text: string; isOther: boolean; firstColor: string; priority: number; event?: typeof dayEvents[number] }> = [];

                  const otherEvents: typeof dayEvents = [];

                  dayEvents.forEach(e => {
                    const text = e.summary || "";
                    const searchStr = text + " " + (e.description || "");
                    const matchedCategory = findMatchingCategory(searchStr, keywordCategories);

                    if (activeCategory?.kind === "starred") {
                      displayItems.push({
                        id: e.id,
                        text,
                        isOther: false,
                        firstColor: "transparent",
                        priority: 999,
                        event: e,
                      });
                    } else if (matchedCategory) {
                      displayItems.push({
                        id: e.id,
                        text,
                        isOther: false,
                        firstColor: matchedCategory.color,
                        priority: matchedCategory.order,
                        event: e,
                      });
                    } else {
                      otherEvents.push(e);
                    }
                  });

                  displayItems.sort((a, b) => {
                    const eventA = a.event;
                    const eventB = b.event;
                    if (!eventA || !eventB) return 0;

                    const isAllDayA = !!eventA.start.date && !eventA.start.dateTime;
                    const isAllDayB = !!eventB.start.date && !eventB.start.dateTime;

                    if (isAllDayA && !isAllDayB) return -1;
                    if (!isAllDayA && isAllDayB) return 1;

                    if (isAllDayA && isAllDayB) {
                      if (a.priority !== b.priority) return a.priority - b.priority;
                      return a.text.localeCompare(b.text, "ko");
                    }

                    // Both are timed events: chronological order by start time
                    const timeA = new Date(eventA.start.dateTime as string).getTime();
                    const timeB = new Date(eventB.start.dateTime as string).getTime();
                    if (timeA !== timeB) return timeA - timeB;
                    return a.text.localeCompare(b.text, "ko");
                  });

                  if (otherEvents.length > 0) {
                    const stars = ".".repeat(otherEvents.length);
                    displayItems.push({ id: "other-group", text: stars, isOther: true, firstColor: "transparent", priority: 9999 });
                  }

                  const displayLimit = displayItems[displayItems.length - 1]?.isOther ? maxEventsCount + 1 : maxEventsCount;

                  // Check boundaries across all 3 months (prev <-> current, current <-> next)
                  const isRightEdge = (idx + 1) % 7 === 0;
                  const nextDay = idx + 1 < days.length ? days[idx + 1] : null;
                  const nextWeekDay = idx + 7 < days.length ? days[idx + 7] : null;

                  const thickRight =
                    isInDisplayRange &&
                    !!nextDay &&
                    isInRange(nextDay) &&
                    !isSameMonth(day, nextDay) &&
                    !isRightEdge;
                  const thickBottom =
                    isInDisplayRange &&
                    !!nextWeekDay &&
                    isInRange(nextWeekDay) &&
                    !isSameMonth(day, nextWeekDay);

                  const borderR = thickRight ? 'border-r-2 border-r-outline z-10' : (!isRightEdge ? 'border-r border-outline-variant' : '');
                  const borderB = thickBottom ? 'border-b-2 border-b-outline z-10' : 'border-b border-outline-variant';

                  const borderClasses = `${borderR} ${borderB}`;

                  if (!isInDisplayRange) {
                    return (
                      <div key={idx} className={`${borderClasses} flex flex-col justify-start px-[1px] py-[2px] text-outline-variant opacity-30 overflow-hidden`}>
                        <div className="w-full flex items-center justify-end h-5">
                          <div className="w-5 h-5 flex items-center justify-center">
                            <span className={`font-time-display text-[12px] leading-none ${isWeekend ? 'font-bold' : ''}`}>{format(day, displayDayFormat)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  let cellBgClass = isTodayDay ? "bg-primary-container/10" : "bg-surface-container-lowest hover:bg-surface-container-low transition-colors";
                  let isCategoryHighlighted = false;

                  if (dayEvents.length > 0 && activeCategory?.kind === "keyword") {
                    cellBgClass = getCategoryColorStyle(activeCategory.color).cellBg;
                    isCategoryHighlighted = true;
                  }

                  const todayBorderR = thickRight ? 'border-r-2' : (!isRightEdge ? 'border-r' : '');
                  const todayBorderB = thickBottom ? 'border-b-2' : 'border-b';
                  const borderStyle = isTodayDay ? `${todayBorderR} ${todayBorderB} border-primary z-20` : borderClasses;

                  const habitStat = habitSummary?.[dateKey];
                  
                  let iconBorderStyle: BorderStyle = "solid";
                  if (habitStat && habitStat.total > 0) {
                    let statusStr = "";
                    if (habitStat.data?.properties) {
                      const statusProp = habitStat.data.properties.find((p: any) => p.type === "status" || p.name === "상태");
                      if (statusProp && statusProp.value) {
                        statusStr = String(statusProp.value);
                      }
                    }
                    if (!statusStr) {
                      if (habitStat.checked === 0) statusStr = "시작 전";
                      else if (habitStat.checked === habitStat.total) statusStr = "완료";
                      else statusStr = "진행 중";
                    }
                    if (statusStr === "시작 전") iconBorderStyle = "dashed";
                    else if (statusStr === "진행 중") iconBorderStyle = "half-dashed";
                  }

                  return (
                    <div
                      key={idx}
                      ref={isCurrentMonthFirstDay ? currentMonthStartRef : undefined}
                      onClick={() => onDateSelect(day)}
                      className={`flex flex-col justify-start px-[1px] py-[2px] cursor-pointer relative overflow-hidden ${borderStyle} ${cellBgClass} ${isSelected ? (isMobileSheetOpen ? 'ring-2 ring-primary ring-inset z-10 bg-primary/10' : 'md:ring-2 md:ring-primary md:ring-inset md:z-10 md:bg-primary/10') : ''} ${isPast && !isTodayDay ? 'opacity-50 grayscale' : ''}`}
                    >
                      <div className="w-full flex items-center justify-end gap-1 h-5">
                        {habitStat && habitStat.total > 0 && (
                          <HabitProgressIcon checked={habitStat.checked} total={habitStat.total} borderStyle={iconBorderStyle} />
                        )}
                        <div className={`w-5 h-5 flex items-center justify-center rounded-sm shrink-0 ${isTodayDay ? 'bg-primary' : 'bg-transparent'}`}>
                          <span className={`font-time-display leading-none ${isTodayDay ? 'text-[11px] text-on-primary' : `text-[12px] ${isRedDay ? 'text-error' : (isPast ? 'text-outline' : 'text-on-surface')}`} ${isWeekend ? 'font-bold' : ''} ${isPast && !isTodayDay ? 'line-through' : ''}`}>
                            {format(day, displayDayFormat)}
                          </span>
                        </div>
                      </div>

                      {isHoliday && (
                        <span className={`self-end text-[9px] ${isTodayDay ? 'text-primary' : 'text-error'} mt-0.5 truncate max-w-full text-right ${isPast && !isTodayDay ? 'line-through' : ''}`}>
                          {dayHolidays[0].summary}
                        </span>
                      )}

                      <div className="mt-auto w-full px-0 flex flex-col justify-end gap-px flex-1 min-h-0 overflow-hidden">
                        {displayItems.slice(0, displayLimit).map((item, i) => {
                          let content;
                          if (item.isOther) {
                            content = (
                              <span className="text-on-surface font-bold px-1">
                                {item.text}
                              </span>
                            );
                          } else if (inlineKeywordRegex) {
                            const parts = item.text.split(inlineKeywordRegex);
                            content = parts.map((part, index) => {
                              const badgeClass = part
                                ? keywordBadgeMap.get(part.toLowerCase())
                                : undefined;
                              if (badgeClass) {
                                return (
                                  <span key={index} className={`${badgeClass} px-0.5 rounded-sm`}>
                                    {part}
                                  </span>
                                );
                              }
                              return <span key={index}>{part}</span>;
                            });
                          } else {
                            content = <span>{item.text}</span>;
                          }

                          return (
                            <div key={i} className={`${eventFontSizeClass} leading-tight text-on-surface truncate py-[0.5px]`}>
                              {content}
                            </div>
                          );
                        })}
                        {displayItems.length > displayLimit && (
                          <div className="flex space-x-1 pl-1 mt-0.5 shrink-0">
                            {displayItems.slice(displayLimit, displayLimit + 3).map((item, i) => {
                              const style = getCategoryColorStyle(item.firstColor);
                              return (
                                <div key={i} className={`w-1.5 h-1.5 ${style.dot} rounded-full`} />
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      </div>
      {isQuotesOpen && (
        <QuotesModal isOpen={isQuotesOpen} onClose={() => setIsQuotesOpen(false)} />
      )}
    </section>
  );
}
