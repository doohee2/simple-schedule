"use client";

import { useState } from "react";
import CategoryCustomizePanel from "./CategoryCustomizePanel";
import NotionSettingsPanel from "./NotionSettingsPanel";
import CalendarSettingsPanel from "./CalendarSettingsPanel";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isOffline: boolean;
}

type SettingsTab = "categories" | "notion" | "calendar";

function SettingsModalContent({
  onClose,
  isOffline,
}: {
  onClose: () => void;
  isOffline: boolean;
}) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("categories");

  return (
    <>
      <div
        className="fixed inset-0 bg-on-background/20 dark:bg-background/40 backdrop-overlay z-[60] transition-opacity duration-300"
        onClick={onClose}
      />
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[92%] max-w-[440px] max-h-[85dvh] bg-surface border border-outline-variant rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.14)] z-[70] flex flex-col overflow-hidden bottom-sheet-enter-active">
        {/* Fixed Header */}
        <div className="shrink-0 px-5 pt-4 pb-3 border-b border-outline-variant flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[22px] text-primary">
                settings
              </span>
              <span>설정</span>
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center text-outline hover:bg-surface-variant rounded-full transition-colors"
              title="닫기"
            >
              <span className="material-symbols-outlined text-[20px]">
                close
              </span>
            </button>
          </div>

          {/* Segmented Tab Bar */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-surface-container-low border border-outline-variant/60 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab("categories")}
              className={`h-9 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                activeTab === "categories"
                  ? "bg-surface text-primary shadow-xs border border-outline-variant/60"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                tune
              </span>
              <span>카테고리 필터</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("notion")}
              className={`h-9 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                activeTab === "notion"
                  ? "bg-surface text-primary shadow-xs border border-outline-variant/60"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-[14px] h-[14px] fill-current shrink-0"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V5.354c0-.606-.233-.933-.888-.887L5.86 5.308c-.467.046-.608.28-.608.98z" />
                <path
                  d="M18.796 5.679L7.357 6.425c-.234.047-.327.234-.327.467v12.271c0 .28.094.513.374.466l11.439-.699c.327-.047.42-.234.42-.514V6.146c0-.28-.14-.513-.467-.467z"
                  opacity=".2"
                />
                <path d="M14.643 8.337v7.697c0 .42-.14.7-.514.7L12.5 16.828c-.28.046-.373-.093-.373-.373v-5.692L8.719 17.06c-.187.234-.327.327-.607.327l-1.354-.093c-.234-.047-.327-.234-.327-.514V8.943c0-.373.14-.606.514-.606l1.354-.093c.28-.047.373.093.373.373v5.692l3.361-6.158c.234-.373.467-.467.747-.514l1.354-.093c.327 0 .5.14.5.793z" />
              </svg>
              <span>노션 설정</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("calendar")}
              className={`h-9 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                activeTab === "calendar"
                  ? "bg-surface text-primary shadow-xs border border-outline-variant/60"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                calendar_month
              </span>
              <span>캘린더 설정</span>
            </button>
          </div>

          {isOffline && (
            <div className="bg-error/10 text-error px-3 py-2 flex items-center gap-2 text-[11px] font-semibold border border-error/20 rounded-xl">
              <span className="material-symbols-outlined text-[16px] shrink-0">
                cloud_off
              </span>
              <span>
                오프라인 상태입니다. 설정 조회만 가능하며 서버 저장은
                온라인에서 가능합니다.
              </span>
            </div>
          )}
        </div>

        {/* Panels Container */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <CategoryCustomizePanel
            isActive={activeTab === "categories"}
            isOffline={isOffline}
            onClose={onClose}
          />
          <NotionSettingsPanel
            isActive={activeTab === "notion"}
            isOffline={isOffline}
            onClose={onClose}
          />
          <CalendarSettingsPanel
            isActive={activeTab === "calendar"}
            onClose={onClose}
          />
        </div>
      </div>
    </>
  );
}

export default function SettingsModal({
  isOpen,
  onClose,
  isOffline,
}: SettingsModalProps) {
  if (!isOpen) return null;
  return <SettingsModalContent onClose={onClose} isOffline={isOffline} />;
}
