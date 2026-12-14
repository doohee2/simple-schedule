"use client";

import { signIn, signOut, useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import { HELP_MESSAGE, APP_VERSION } from "@/config";

const SettingsModal = dynamic(() => import("./SettingsModal"), {
  ssr: false,
});
import { useNetworkStatus, useNetworkCheck } from "@/hooks/useNetworkStatus";
import { useEffectiveUser } from "@/hooks/useEffectiveUser";
import { resetFatalSessionError } from "@/lib/fetchWithSessionRetry";
import { purgeAllOfflineSnapshots } from "@/lib/offlineCache";

export default function Header() {
  const { data: session } = useSession();
  const { image: effectiveImage, hasEffectiveSession } = useEffectiveUser();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isSessionExpiredOpen, setIsSessionExpiredOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const isOnline = useNetworkStatus();
  const checkNetwork = useNetworkCheck();
  const [isCheckingNetwork, setIsCheckingNetwork] = useState(false);
  const isHandlingExpiryRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setImgError(false);
  }, [effectiveImage]);

  // 사용자가 헤더의 프로필 아이콘을 직접 눌러 자발적으로 로그아웃할 때만 PWA 캐시 및 로컬 스냅샷 삭제
  const handleManualSignOut = async () => {
    resetFatalSessionError();
    purgeAllOfflineSnapshots();
    try {
      if (typeof window !== "undefined" && "caches" in window) {
        const cacheNames = await window.caches.keys();
        await Promise.all(cacheNames.map((name) => window.caches.delete(name)));
        console.log("[PWA Security] Offline runtime caches purged successfully.");
      }
    } catch (e) {
      console.error("[PWA Security] Error purging offline caches:", e);
    }
    signOut({ callbackUrl: "/" });
  };

  useEffect(() => {
    // 💡 오프라인 상태일 때는 세션 만료 처리를 절대 진행하지 않음 (로컬 캐시 보존 및 오프라인 읽기 전용 모드 유지)
    if (!isOnline) {
      return;
    }

    // @ts-ignore
    if ((session as any)?.error === "RefreshAccessTokenError") {
      // 중복 alert/모달 루프 방지: 1회만 모달 노출
      if (!isHandlingExpiryRef.current) {
        isHandlingExpiryRef.current = true;
        setIsSessionExpiredOpen(true);
      }
    } else {
      isHandlingExpiryRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(session as any)?.error, isOnline]);

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const handleManualNetworkCheck = async () => {
    if (isCheckingNetwork) return;
    setIsCheckingNetwork(true);
    try {
      await Promise.all([
        checkNetwork(),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
    } finally {
      setIsCheckingNetwork(false);
    }
  };

  return (
    <header className="bg-surface flex items-center justify-between px-2 sm:px-margin-mobile h-12 w-full z-40 relative flex-shrink-0 border-b border-outline-variant max-w-[1200px] mx-auto transition-colors duration-300">
      {/* Left side: Title + Offline Badge */}
      <div className="flex items-center gap-1">
        <div 
          onClick={() => setIsHelpOpen(true)}
          className="flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity active:scale-[0.98]"
          title="앱 정보 및 안내"
        >
          <span className="material-symbols-outlined text-[28px] sm:text-[32px] text-[#0066ff] dark:text-[#d0ebff] transition-colors duration-300 drop-shadow-sm" style={{ fontVariationSettings: "'FILL' 1" }}>
            calendar_month
          </span>
          <svg viewBox="0 0 360 60" className="h-[28px] sm:h-[34px] w-auto drop-shadow-sm" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ fontFamily: 'var(--font-plus-jakarta-sans), sans-serif' }}>
            <text x="0" y="45" fontWeight="800" fontSize="42" letterSpacing="-0.02em" className="fill-[#0066ff] dark:fill-[#d0ebff] transition-colors duration-300">Simple</text>
            <circle cx="18" cy="10" r="4" className="fill-[#0066ff] dark:fill-[#d0ebff] transition-colors duration-300"/>
            <text x="145" y="45" fontWeight="700" fontSize="42" letterSpacing="-0.02em" className="fill-[#1e293b] dark:fill-[#ffffff] transition-colors duration-300">Schedule</text>
          </svg>
        </div>
        {!isOnline && (
          <button
            type="button"
            onClick={() => void handleManualNetworkCheck()}
            disabled={isCheckingNetwork}
            aria-label="오프라인 상태 — 탭하여 연결 다시 확인"
            title={
              isCheckingNetwork
                ? "네트워크 연결 확인 중..."
                : "오프라인 상태 (탭하여 연결 다시 확인)"
            }
            className="flex items-center justify-center w-8 h-8 rounded-full text-error ml-0.5 hover:bg-error/10 active:scale-95 transition-all cursor-pointer disabled:cursor-wait"
          >
            {isCheckingNetwork ? (
              <span className="material-symbols-outlined text-[20px] sm:text-[22px] animate-spin">
                sync
              </span>
            ) : (
              <span className="material-symbols-outlined text-[22px] sm:text-[24px] animate-pulse">
                cloud_off
              </span>
            )}
          </button>
        )}
      </div>
      
      {/* Right side: Theme + Session controls */}
      <div className="flex items-center gap-0.5">
        <button 
          onClick={toggleTheme}
          className="text-primary hover:opacity-80 transition-opacity active:scale-95 flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9"
          title="테마 변경"
        >
          <span className="material-symbols-outlined text-[20px] sm:text-[22px]" style={{ fontVariationSettings: "'FILL' 0" }}>
            {mounted && resolvedTheme === "dark" ? "light_mode" : "dark_mode"}
          </span>
        </button>
        {hasEffectiveSession ? (
          <div className="flex items-center gap-0 sm:gap-0.5">
            <button 
              onClick={() => window.dispatchEvent(new Event("openCalendarSelector"))}
              className="hover:opacity-80 transition-opacity active:scale-95 flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 text-primary bg-transparent rounded-full"
              title="캘린더 선택"
            >
              <span className="material-symbols-outlined text-[20px]">calendar_month</span>
            </button>
            <button 
              onClick={() => setIsSettingsModalOpen(true)}
              className="hover:opacity-80 transition-opacity active:scale-95 flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 text-primary bg-transparent rounded-full"
              title="설정"
            >
              <span className="material-symbols-outlined text-[20px]">settings</span>
            </button>
            <button 
              onClick={() => handleManualSignOut()} 
              title="로그아웃"
              className="hover:opacity-80 transition-opacity active:scale-95 flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 relative group ml-0.5"
            >
              {effectiveImage && !imgError ? (
                <div className="relative w-6 h-6 sm:w-7 sm:h-7 rounded-full overflow-hidden border border-primary/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img 
                    src={effectiveImage} 
                    alt="Profile" 
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover" 
                    onError={() => setImgError(true)}
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity duration-200">
                    <span className="material-symbols-outlined text-white text-[13px]">logout</span>
                  </div>
                </div>
              ) : (
                <span className="material-symbols-outlined text-primary text-[22px] sm:text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                  account_circle
                </span>
              )}
            </button>
          </div>
        ) : (
          <button 
            onClick={() => signIn("google")} 
            title="로그인"
            className="text-outline hover:text-primary hover:opacity-80 transition-all active:scale-95 flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 ml-0.5"
          >
            <span className="material-symbols-outlined text-[22px] sm:text-[24px]" style={{ fontVariationSettings: "'FILL' 0" }}>
              account_circle
            </span>
          </button>
        )}
      </div>

      {/* Help Modal */}
      {isHelpOpen && (
        <>
          <div className="fixed inset-0 bg-on-background/20 dark:bg-background/40 backdrop-overlay z-[60] transition-opacity duration-300" onClick={() => setIsHelpOpen(false)}></div>
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-[400px] bg-surface border border-outline-variant rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.12)] z-[70] overflow-hidden bottom-sheet-enter-active">
            <div className="p-6 pb-6">
              <div className="flex items-center justify-between mb-4 border-b border-outline-variant pb-3">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[26px] text-[#0066ff] dark:text-[#d0ebff] transition-colors duration-300 drop-shadow-sm" style={{ fontVariationSettings: "'FILL' 1" }}>
                    calendar_month
                  </span>
                  <svg viewBox="0 0 360 60" className="h-[26px] w-auto drop-shadow-sm" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ fontFamily: 'var(--font-plus-jakarta-sans), sans-serif' }}>
                    <text x="0" y="45" fontWeight="800" fontSize="42" letterSpacing="-0.02em" className="fill-[#0066ff] dark:fill-[#d0ebff] transition-colors duration-300">Simple</text>
                    <circle cx="18" cy="10" r="4" className="fill-[#0066ff] dark:fill-[#d0ebff] transition-colors duration-300"/>
                    <text x="145" y="45" fontWeight="700" fontSize="42" letterSpacing="-0.02em" className="fill-[#1e293b] dark:fill-[#ffffff] transition-colors duration-300">Schedule</text>
                  </svg>
                </div>
                <button onClick={() => setIsHelpOpen(false)} className="w-8 h-8 flex items-center justify-center text-outline hover:bg-surface-variant rounded-full transition-colors">
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
              <p className="text-on-surface-variant text-sm leading-relaxed mb-6 font-body-sm">
                {HELP_MESSAGE}
              </p>
              <div className="flex flex-col gap-3">
                <button 
                  onClick={async () => {
                    if ("serviceWorker" in navigator && "caches" in window) {
                      try {
                        const registrations = await navigator.serviceWorker.getRegistrations();
                        for (const reg of registrations) {
                          await reg.unregister();
                        }
                        const cacheKeys = await caches.keys();
                        for (const key of cacheKeys) {
                          await caches.delete(key);
                        }
                      } catch (err) {
                        console.error("Cache reset error:", err);
                      }
                    }
                    window.location.reload();
                  }}
                  className="w-full h-12 bg-surface-variant text-on-surface-variant rounded-xl font-bold text-sm hover:bg-surface-variant/80 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]">update</span>
                  <span>최신 버전으로 업데이트</span>
                </button>

                <div className="flex items-center justify-between px-1 pt-1 text-xs text-outline">
                  <a
                    href="https://landing-doohee2.vercel.app/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline hover:text-on-surface transition-colors"
                  >
                    개인정보처리방침
                  </a>
                  <span className="text-[11px] opacity-75">{APP_VERSION}</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Unified Settings Modal */}
      {isSettingsModalOpen && (
        <SettingsModal
          isOpen={isSettingsModalOpen}
          onClose={() => setIsSettingsModalOpen(false)}
          isOffline={!isOnline}
        />
      )}

      {/* Session Expired In-App Modal */}
      {isSessionExpiredOpen && (
        <>
          <div 
            className="fixed inset-0 bg-on-background/20 dark:bg-background/40 backdrop-overlay z-[80] transition-opacity duration-300" 
            onClick={() => setIsSessionExpiredOpen(false)}
          />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-[360px] bg-surface border border-outline-variant rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.16)] z-[90] overflow-hidden bottom-sheet-enter-active">
            <div className="p-6">
              <div className="flex items-center gap-2.5 mb-3 text-error">
                <span className="material-symbols-outlined text-[28px]">sync_problem</span>
                <h3 className="text-base font-bold text-on-surface">로그인 세션 만료</h3>
              </div>
              <p className="text-on-surface-variant text-xs sm:text-sm leading-relaxed mb-6 font-body-sm">
                Google 계정 연결이 만료되었습니다. 최신 일정과 노션 습관을 안전하게 동기화하려면 다시 로그인해 주세요.
              </p>
              <div className="flex gap-2.5">
                <button
                  onClick={() => setIsSessionExpiredOpen(false)}
                  className="flex-1 h-11 bg-surface-variant text-on-surface-variant rounded-xl font-bold text-xs hover:bg-surface-variant/80 active:scale-[0.98] transition-all"
                >
                  나중에 (조회 유지)
                </button>
                <button
                  onClick={() => {
                    setIsSessionExpiredOpen(false);
                    signIn("google");
                  }}
                  className="flex-1 h-11 bg-primary text-on-primary rounded-xl font-bold text-xs hover:opacity-90 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <span className="material-symbols-outlined text-[18px]">login</span>
                  <span>다시 로그인</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
