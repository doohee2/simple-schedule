"use client";

import { useEffect, useState, useRef } from "react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { HabitSummaryMap } from "@/hooks/useCalendar";
import { useEffectiveUser } from "@/hooks/useEffectiveUser";
import { loadOfflineHabitSummary } from "@/lib/offlineCache";
import { fetchWithSessionRetry } from "@/lib/fetchWithSessionRetry";

export type HabitPropertyValue = boolean | string | number | null | undefined;

export interface HabitProperty {
  id: string;
  name: string;
  type: 'checkbox' | 'status' | 'select' | 'rich_text' | 'number' | 'title' | 'other';
  value: HabitPropertyValue;
  options?: { id: string; name: string; color?: string }[];
}

interface NotionHabitChecklistProps {
  selectedDate: Date | null;
  onBack?: () => void;
  isOffline?: boolean;
  onPageUrlChange?: (url: string | null) => void;
  habitSummary?: HabitSummaryMap;
}

function AutoResizeTextarea({
  value,
  onChange,
  placeholder,
  disabled,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "42px";
    const nextHeight = Math.min(el.scrollHeight, 160);
    el.style.height = `${Math.max(nextHeight, 42)}px`;
    el.style.overflowY = el.scrollHeight > 160 ? "auto" : "hidden";
  };

  useEffect(() => {
    adjustHeight();
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      value={value}
      disabled={disabled}
      rows={1}
      onChange={(e) => {
        onChange(e.target.value);
        adjustHeight();
      }}
      placeholder={placeholder}
      style={{ minHeight: "42px", maxHeight: "160px" }}
      className={`w-full py-2.5 px-3 bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-outline-variant focus:outline-none focus:border-primary transition-all resize-none leading-5 ${
        disabled ? "opacity-70 cursor-not-allowed" : ""
      }`}
    />
  );
}

export default function NotionHabitChecklist({ selectedDate, isOffline = false, onPageUrlChange, habitSummary }: NotionHabitChecklistProps) {
  const queryClient = useQueryClient();
  const { email } = useEffectiveUser();
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [configured, setConfigured] = useState<boolean>(true);
  const [found, setFound] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");
  const [pageId, setPageId] = useState<string | null>(null);
  const [pageUrl, setPageUrl] = useState<string | null>(null);
  const [properties, setProperties] = useState<HabitProperty[]>([]);
  const [hasChanges, setHasChanges] = useState<boolean>(false);

  useEffect(() => {
    onPageUrlChange?.(pageUrl);
  }, [pageUrl, onPageUrlChange]);

  const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd");

  const applySummaryEntry = (summaryData: HabitSummaryMap | undefined | null) => {
    if (!summaryData) return false;
    const daySummary = summaryData[dateStr];
    if (daySummary?.data) {
      setConfigured(daySummary.data.configured ?? true);
      setFound(daySummary.data.found ?? true);
      setMessage("");
      setPageId(daySummary.data.pageId || null);
      setPageUrl(daySummary.data.url || null);
      setProperties((daySummary.data.properties as HabitProperty[]) || []);
      setLoading(false);
      return true;
    }
    return false;
  };

  const fetchHabits = async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    setSaveSuccess(false);
    setHasChanges(false);

    if (!forceRefresh) {
      // 1. Props로 전달된 최신 habitSummary 우선 확인 (오프라인 placeholderData 포함)
      if (applySummaryEntry(habitSummary)) {
        return;
      }

      // 2. React Query 캐시 내 3개월 구간 확인
      const cachedQueries = queryClient.getQueriesData<HabitSummaryMap>({ queryKey: ["notion-habits-summary"] });
      const todayStr = format(new Date(), "yyyy-MM-dd");
      for (const [key, summaryData] of cachedQueries) {
        if (!summaryData) continue;
        const queryState = queryClient.getQueryState(key);
        const start = key[2] as string;
        const end = key[3] as string;
        if (typeof start === "string" && typeof end === "string" && dateStr >= start && dateStr <= end) {
          if (applySummaryEntry(summaryData)) {
            return;
          }
          // 온라인 상태에서 요약 동기화가 진행 중이거나 오늘자 레코드가 비어 있다면 직접 최신 조회 시도
          if (!isOffline && (queryState?.fetchStatus === "fetching" || dateStr === todayStr)) {
            break;
          }
          setConfigured(true);
          setFound(false);
          setMessage(`해당 날짜(${dateStr})의 노션 습관 체크리스트 레코드가 없습니다. 노션 데이터베이스에 '${dateStr}' 날짜 레코드를 생성해 주세요.`);
          setPageId(null);
          setPageUrl(null);
          setProperties([]);
          setLoading(false);
          return;
        }
      }

      // 3. 로컬 오프라인 스냅샷 직접 조회 (범위 밖 날짜나 초기 부팅 시)
      const offlineSnapshot = email ? loadOfflineHabitSummary(email) : null;
      if (offlineSnapshot && applySummaryEntry(offlineSnapshot.summary)) {
        return;
      }
    }

    // 오프라인 상태에서는 미캐시 개별 API 호출 차단 후 안내
    if (isOffline) {
      setConfigured(true);
      setFound(false);
      setMessage(`${dateStr} 날짜의 로컬에 저장된 체크리스트가 없습니다.`);
      setPageId(null);
      setPageUrl(null);
      setProperties([]);
      setLoading(false);
      return;
    }

    try {
      const todayStr = format(new Date(), "yyyy-MM-dd");
      const bypassCache = forceRefresh || dateStr === todayStr;
      const url = `/api/notion/habits?date=${encodeURIComponent(dateStr)}${bypassCache ? `&fresh=${Date.now()}` : ""}`;
      const res = await fetchWithSessionRetry(
        url,
        bypassCache ? { cache: "no-store" } : undefined
      );
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "노션 정보를 불러오는 중 오류가 발생했습니다.");
        setLoading(false);
        return;
      }

      setConfigured(data.configured ?? true);
      setFound(data.found ?? false);
      setMessage(data.message || "");
      setPageId(data.pageId || null);
      setPageUrl(data.url || null);
      setProperties(data.properties || []);

      if (forceRefresh || (data.found && !habitSummary?.[dateStr]?.data?.found)) {
        queryClient.invalidateQueries({ queryKey: ["notion-habits-summary"] });
      }
    } catch (err) {
      console.error("Failed to fetch habits:", err);
      setErrorMsg("네트워크 통신 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchHabits(false);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateStr]);

  useEffect(() => {
    if (!hasChanges && habitSummary?.[dateStr]?.data) {
      const timer = setTimeout(() => {
        applySummaryEntry(habitSummary);
      }, 0);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habitSummary, dateStr]);

  const handleValueChange = (index: number, newValue: HabitPropertyValue) => {
    if (isOffline) return;
    setProperties((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], value: newValue };
      return copy;
    });
    setHasChanges(true);
    setSaveSuccess(false);
  };

  const handleSave = async () => {
    if (isOffline || !pageId) return;

    setSaving(true);
    setErrorMsg(null);
    setSaveSuccess(false);

    try {
      const res = await fetchWithSessionRetry("/api/notion/habits", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          pageId,
          updates: properties,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setSaveSuccess(true);
        setHasChanges(false);
        queryClient.invalidateQueries({ queryKey: ["notion-habits-summary"] });
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        setErrorMsg(data.error || data.details || "저장 중 오류가 발생했습니다.");
      }
    } catch (err) {
      console.error("Failed to save habits:", err);
      setErrorMsg("저장 중 네트워크 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3 text-primary animate-pulse">
        <span className="material-symbols-outlined text-4xl animate-spin">sync</span>
        <span className="text-sm font-medium text-on-surface-variant">노션 습관 체크리스트 불러오는 중...</span>
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="flex flex-col items-center justify-center py-8 w-full text-center my-2 gap-2">
        <span className="material-symbols-outlined text-4xl text-outline-variant opacity-60">settings_ethernet</span>
        <div className="flex flex-col gap-1 w-full px-2">
          <h4 className="font-bold text-on-surface text-sm">노션 연동이 설정되지 않았습니다</h4>
          <p className="text-xs text-on-surface-variant leading-relaxed break-keep w-full">
            상단 헤더의 설정(⚙️) 아이콘을 눌러 액세스 토큰과 데이터베이스 ID를 등록해주세요.
          </p>
        </div>
      </div>
    );
  }

  if (!found) {
    return (
      <div className="flex flex-col items-center justify-center py-8 w-full text-center my-2 gap-3">
        <span className="material-symbols-outlined text-4xl text-outline-variant opacity-60">event_busy</span>
        <div className="flex flex-col gap-1 w-full px-2">
          <h4 className="font-bold text-on-surface text-sm">체크리스트가 없습니다</h4>
          <p className="text-xs text-on-surface-variant leading-relaxed break-keep w-full">
            {message || `${dateStr} 날짜의 노션 레코드가 없습니다. 노션 데이터베이스에서 레코드를 생성해주세요.`}
          </p>
        </div>
        {!isOffline && (
          <button
            onClick={() => fetchHabits(true)}
            className="mt-1 px-4 py-2 bg-surface-variant text-on-surface-variant rounded-xl text-xs font-bold hover:opacity-80 transition-opacity flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            다시 확인
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 pb-4">
      {isOffline && (
        <div className="bg-error/10 text-error py-2 px-3 text-xs font-semibold flex items-center gap-2 border border-error/20 rounded-lg">
          <span className="material-symbols-outlined text-[16px]">cloud_off</span>
          <span>오프라인 모드입니다. 로컬에 저장된 노션 습관 조회만 가능하며 변경사항 저장 및 실시간 갱신이 차단됩니다.</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-error-container/40 text-error py-2 px-3 text-xs font-medium flex items-center gap-2 border border-error/20">
          <span className="material-symbols-outlined text-[16px]">error</span>
          <span>{errorMsg}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="bg-[#c6f6d5] dark:bg-[#137333]/30 text-[#137333] dark:text-[#c6f6d5] py-2 px-3 text-xs font-bold flex items-center gap-2 transition-all">
          <span className="material-symbols-outlined text-[16px]">check_circle</span>
          <span>변경사항이 노션에 성공적으로 저장되었습니다!</span>
        </div>
      )}

      {/* Properties List */}
      <div className="flex flex-col gap-2">
        {properties.map((prop, idx) => {
          if (prop.type === "checkbox") {
            const isChecked = Boolean(prop.value);
            return (
              <div
                key={prop.id}
                onClick={() => handleValueChange(idx, !isChecked)}
                className={`flex items-center justify-between p-4 border transition-all select-none ${
                  isOffline ? "opacity-70 cursor-not-allowed pointer-events-none" : "cursor-pointer"
                } ${
                  isChecked
                    ? "bg-primary/10 border-primary/40 text-on-surface"
                    : "bg-surface-container-lowest border-outline-variant text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <span className={`text-sm font-semibold ${isChecked ? "line-through text-on-surface/70" : ""}`}>
                  {prop.name}
                </span>
                <div
                  className={`w-5 h-5 flex items-center justify-center transition-colors ${
                    isChecked ? "bg-primary text-on-primary" : "border-2 border-outline bg-transparent"
                  }`}
                >
                  {isChecked && <span className="material-symbols-outlined text-[16px] font-bold">check</span>}
                </div>
              </div>
            );
          }

          if (prop.type === "status" || prop.type === "select") {
            return (
              <div key={prop.id} className="flex flex-col gap-1.5 p-3.5 bg-surface-container-lowest border border-outline-variant">
                <label className="text-xs font-bold text-on-surface-variant flex items-center justify-between">
                  <span>{prop.name}</span>
                  <span className="text-[10px] uppercase tracking-wider text-outline px-1.5 py-0.5 bg-surface-variant rounded">
                    {prop.type}
                  </span>
                </label>
                <select
                  value={String(prop.value || "")}
                  disabled={isOffline}
                  onChange={(e) => handleValueChange(idx, e.target.value)}
                  className={`w-full h-[42px] px-3 bg-surface border border-outline-variant text-sm font-medium text-on-surface focus:outline-none focus:border-primary transition-all ${isOffline ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <option value="">선택 없음</option>
                  {(prop.options || []).map((opt) => (
                    <option key={opt.id} value={opt.name}>
                      {opt.name}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          if (prop.type === "rich_text" || prop.type === "title" || prop.type === "number") {
            return (
              <div key={prop.id} className="flex flex-col gap-1.5 p-3.5 bg-surface-container-lowest border border-outline-variant">
                <label className="text-xs font-bold text-on-surface-variant flex items-center justify-between">
                  <span>{prop.name}</span>
                  <span className="text-[10px] text-outline px-1.5 py-0.5 bg-surface-variant rounded">
                    {prop.type === "rich_text" ? "코멘트 / 메모" : prop.type === "number" ? "숫자" : "제목"}
                  </span>
                </label>
                {prop.type === "number" ? (
                  <input
                    type="number"
                    disabled={isOffline}
                    value={String(prop.value ?? "")}
                    onChange={(e) => handleValueChange(idx, e.target.value)}
                    placeholder={`${prop.name} 입력...`}
                    className={`w-full h-[42px] px-3 bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-outline-variant focus:outline-none focus:border-primary transition-all ${isOffline ? "opacity-70 cursor-not-allowed" : ""}`}
                  />
                ) : (
                  <AutoResizeTextarea
                    value={String(prop.value ?? "")}
                    onChange={(val) => handleValueChange(idx, val)}
                    placeholder={`${prop.name} 입력...`}
                    disabled={isOffline}
                  />
                )}
              </div>
            );
          }

          return null;
        })}
      </div>

      {/* Save Button */}
      <div className="mt-2 pt-2 border-t border-outline-variant flex items-center gap-3">
        <button
          onClick={() => fetchHabits(true)}
          disabled={loading || saving || isOffline}
          className="w-[48px] h-[48px] shrink-0 bg-surface-variant text-on-surface-variant font-bold text-xs hover:opacity-90 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50"
          title={isOffline ? "오프라인 상태에서는 갱신할 수 없습니다." : "새로고침"}
        >
          <span className="material-symbols-outlined text-[20px]">refresh</span>
        </button>
        {pageUrl && (
          <a
            href={pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-[48px] h-[48px] shrink-0 bg-surface-variant text-on-surface-variant hover:opacity-90 active:scale-95 transition-all flex items-center justify-center"
            aria-label="노션 원본 페이지 바로가기"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-[20px] h-[20px] fill-current"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V5.354c0-.606-.233-.933-.888-.887L5.86 5.308c-.467.046-.608.28-.608.98z" />
              <path
                d="M18.796 5.679L7.357 6.425c-.234.047-.327.234-.327.467v12.271c0 .28.094.513.374.466l11.439-.699c.327-.047.42-.234.42-.514V6.146c0-.28-.14-.513-.467-.467z"
                opacity=".2"
              />
              <path d="M14.643 8.337v7.697c0 .42-.14.7-.514.7L12.5 16.828c-.28.046-.373-.093-.373-.373v-5.692L8.719 17.06c-.187.234-.327.327-.607.327l-1.354-.093c-.234-.047-.327-.234-.327-.514V8.943c0-.373.14-.606.514-.606l1.354-.093c.28-.047.373.093.373.373v5.692l3.361-6.158c.234-.373.467-.467.747-.514l1.354-.093c.327 0 .5.14.5.793z" />
            </svg>
          </a>
        )}
        <button
          onClick={handleSave}
          disabled={saving || !hasChanges || isOffline}
          className="flex-1 h-[48px] bg-primary text-on-primary font-bold text-xs md:text-sm hover:opacity-90 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {saving ? (
            <>
              <span className="material-symbols-outlined animate-spin text-[20px]">refresh</span>
              노션에 저장 중...
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-[20px]">save</span>
              {isOffline ? "오프라인 (조회 전용 모드)" : hasChanges ? "변경사항 노션에 저장" : "저장됨 (변경사항 없음)"}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
