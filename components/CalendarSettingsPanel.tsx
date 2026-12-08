"use client";

import { useState } from "react";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { syncPrefetchForModeChange } from "@/lib/quotePrefetch";

interface CalendarSettingsPanelProps {
  isActive: boolean;
  onClose: () => void;
}

type FontSizeOption = "sm" | "md" | "lg";

export default function CalendarSettingsPanel({
  isActive,
  onClose,
}: CalendarSettingsPanelProps) {
  const isOnline = useNetworkStatus();
  const [fontSize, setFontSize] = useState<FontSizeOption>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("calendar_font_size");
      if (saved === "sm" || saved === "md" || saved === "lg") {
        return saved;
      }
    }
    return "md";
  });

  const [useZenQuotes, setUseZenQuotes] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("use_zen_quotes") !== "false";
    }
    return true;
  });

  const [useIdioms, setUseIdioms] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("use_idioms") === "true";
    }
    return false;
  });

  const [showOnStartup, setShowOnStartup] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("show_quotes_on_startup") !== "false";
    }
    return true;
  });

  const handleFontSizeChange = (size: FontSizeOption) => {
    setFontSize(size);
    if (typeof window !== "undefined") {
      localStorage.setItem("calendar_font_size", size);
      window.dispatchEvent(new Event("calendar_font_size_change"));
    }
  };

  const handleToggleZenQuotes = (val: boolean) => {
    if (!val && !useIdioms) return;
    setUseZenQuotes(val);
    if (typeof window !== "undefined") {
      localStorage.setItem("use_zen_quotes", val ? "true" : "false");
    }
    syncPrefetchForModeChange({ useZenQuotes: val, useIdioms }, isOnline);
  };

  const handleToggleIdioms = (val: boolean) => {
    if (!val && !useZenQuotes) return;
    setUseIdioms(val);
    if (typeof window !== "undefined") {
      localStorage.setItem("use_idioms", val ? "true" : "false");
    }
    syncPrefetchForModeChange({ useZenQuotes, useIdioms: val }, isOnline);
  };

  const handleToggleStartup = (val: boolean) => {
    setShowOnStartup(val);
    if (typeof window !== "undefined") {
      localStorage.setItem("show_quotes_on_startup", val ? "true" : "false");
    }
  };

  return (
    <div
      className={`flex-1 min-h-0 flex-col ${isActive ? "flex" : "hidden"}`}
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-4">
        {/* 캘린더 글자 크기 */}
        <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60">
          <span className="block text-xs font-bold text-on-surface-variant mb-2.5 font-label">
            캘린더 글자 크기
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "sm", label: "작게", desc: "9px" },
                { id: "md", label: "중간", desc: "11px" },
                { id: "lg", label: "크게", desc: "12px" },
              ] as const
            ).map((item) => {
              const isSelected = fontSize === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleFontSizeChange(item.id)}
                  className={`flex flex-col items-center justify-center py-2 px-2 rounded-lg border text-xs transition-all ${
                    isSelected
                      ? "bg-primary/10 border-primary text-primary font-bold shadow-xs ring-1 ring-primary/30"
                      : "bg-surface border-outline-variant text-on-surface hover:bg-surface-variant/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <div
                      className={`w-3.5 h-3.5 rounded-[999px] border flex items-center justify-center ${
                        isSelected
                          ? "border-primary bg-primary"
                          : "border-outline text-transparent"
                      }`}
                    >
                      {isSelected && (
                        <div className="w-1.5 h-1.5 rounded-[999px] bg-on-primary" />
                      )}
                    </div>
                    <span>{item.label}</span>
                  </div>
                  <span className="text-[10px] opacity-70 font-normal">
                    {item.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 오늘의 인용구 설정 */}
        <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/60 flex flex-col gap-3">
          <span className="block text-xs font-bold text-on-surface-variant font-label">
            오늘의 인용구
          </span>
          <div className="flex flex-wrap justify-between items-center gap-y-2.5">
            <div className="flex gap-4">
              <label className="flex items-center space-x-1.5 cursor-pointer hover:opacity-100 transition-opacity">
                <input
                  type="checkbox"
                  checked={useZenQuotes}
                  onChange={(e) => handleToggleZenQuotes(e.target.checked)}
                  className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/50 cursor-pointer accent-primary"
                />
                <span className="text-xs font-medium text-on-surface">
                  ZenQuotes
                </span>
              </label>
              <label className="flex items-center space-x-1.5 cursor-pointer hover:opacity-100 transition-opacity">
                <input
                  type="checkbox"
                  checked={useIdioms}
                  onChange={(e) => handleToggleIdioms(e.target.checked)}
                  className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/50 cursor-pointer accent-primary"
                />
                <span className="text-xs font-medium text-on-surface">
                  사자성어
                </span>
              </label>
            </div>
            <label className="flex items-center space-x-1.5 cursor-pointer hover:opacity-100 transition-opacity ml-auto">
              <input
                type="checkbox"
                checked={showOnStartup}
                onChange={(e) => handleToggleStartup(e.target.checked)}
                className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/50 cursor-pointer accent-primary"
              />
              <span className="text-xs font-medium text-on-surface">
                시작 시 확인
              </span>
            </label>
          </div>
          <p className="text-[11px] text-on-surface-variant leading-tight">
            ZenQuotes와 사자성어 중 최소 1개는 선택되어 있어야 합니다.
          </p>
        </div>
      </div>

      <div className="shrink-0 px-5 py-3.5 border-t border-outline-variant bg-surface flex items-center">
        <button
          type="button"
          onClick={onClose}
          className="w-full h-11 bg-surface-variant text-on-surface-variant rounded-xl font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all"
        >
          닫기
        </button>
      </div>
    </div>
  );
}
