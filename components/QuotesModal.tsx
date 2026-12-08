"use client";

import React, { useState, useEffect } from "react";
import { usePrefetchedQuote } from "@/hooks/usePrefetchedQuote";

interface QuotesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function QuotesModal({ isOpen, onClose }: QuotesModalProps) {
  const [showTranslation, setShowTranslation] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const {
    currentQuote,
    isLoading,
    isRefreshing,
    isTranslating,
    errorMessage,
    isOffline,
    useZenQuotes,
    useIdioms,
    showOnStartup,
    refreshQuote,
    requestTranslation,
    toggleZenQuotes,
    toggleIdioms,
    toggleShowOnStartup,
  } = usePrefetchedQuote();

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!isOpen) return null;

  const handleClose = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    onClose();
  };

  const handleReveal = () => {
    setShowTranslation(true);
    void requestTranslation();
  };

  const handleTTS = (e: React.MouseEvent) => {
    e.stopPropagation();

    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    if (isPlaying) {
      window.speechSynthesis.cancel();
      setIsPlaying(false);
      return;
    }

    let text = "";
    let lang = "";
    if (currentQuote?.type === "zen" && currentQuote.en) {
      text = currentQuote.en;
      lang = "en-US";
    } else if (currentQuote?.type === "idiom" && currentQuote.hangul) {
      text = currentQuote.hangul;
      lang = "ko-KR";
    }

    if (text) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.9;

      utterance.onend = () => setIsPlaying(false);
      utterance.onerror = () => setIsPlaying(false);

      setIsPlaying(true);
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleRefresh = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOffline) return;

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setShowTranslation(false);
    void refreshQuote();
  };

  const isBusy = isRefreshing || isLoading;
  const koreanTranslation =
    currentQuote?.type === "zen"
      ? currentQuote.ko ||
        (isOffline
          ? "오프라인 상태에서는 번역을 가져올 수 없습니다."
          : isTranslating
            ? "번역 중..."
            : "")
      : "";

  return (
    <>
      <div
        className="fixed inset-0 bg-on-background/30 dark:bg-background/60 backdrop-overlay z-[80] transition-opacity duration-300"
        onClick={handleClose}
      />
      <div
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-[420px] bg-surface border border-outline-variant rounded-3xl shadow-[0_12px_48px_rgba(0,0,0,0.15)] z-[90] overflow-hidden bottom-sheet-enter-active flex flex-col cursor-pointer"
        onClick={handleReveal}
      >
        <div className="px-7 pt-7 pb-2.5 relative min-h-[220px] flex flex-col justify-center">
          <div className="absolute top-3 right-3 flex items-center space-x-0.5 z-50">
            <button
              onClick={handleRefresh}
              disabled={isBusy || isOffline}
              className={`w-11 h-11 flex items-center justify-center rounded-full transition-colors ${
                isOffline || isBusy
                  ? "text-outline/40 cursor-not-allowed"
                  : "text-outline hover:bg-surface-variant hover:text-on-surface"
              }`}
              title={
                isOffline
                  ? "오프라인 상태에서는 새 명언을 불러올 수 없습니다."
                  : "새 명언 가져오기"
              }
            >
              <span
                className={`material-symbols-outlined text-[22px] ${
                  isBusy ? "animate-spin" : ""
                }`}
              >
                refresh
              </span>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleClose();
              }}
              className="w-11 h-11 flex items-center justify-center text-outline hover:bg-surface-variant hover:text-on-surface rounded-full transition-colors"
            >
              <span className="material-symbols-outlined text-[24px]">close</span>
            </button>
          </div>

          <div className="absolute top-5 left-5 text-outline/30 select-none">
            <span
              className="material-symbols-outlined text-[48px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              lightbulb
            </span>
          </div>

          {isLoading && !currentQuote ? (
            <div className="flex flex-col items-center justify-center py-10 space-y-4">
              <span className="material-symbols-outlined animate-spin text-[32px] text-primary">
                progress_activity
              </span>
              <p className="text-sm font-medium text-on-surface-variant animate-pulse">
                가져오는 중...
              </p>
            </div>
          ) : errorMessage && !currentQuote ? (
            <div className="text-center py-6">
              <p className="text-error font-medium mb-2">불러오지 못했습니다.</p>
              <p className="text-sm text-on-surface-variant">{errorMessage}</p>
            </div>
          ) : currentQuote ? (
            <div className="relative z-10 pt-6 pb-2">
              {currentQuote.type === "zen" && (
                <div className="mb-6">
                  <p className="text-xl md:text-2xl font-bold text-on-surface leading-snug tracking-tight font-plus-jakarta">
                    &ldquo;{currentQuote.en}&rdquo;
                  </p>

                  <div className="flex items-center justify-between mt-4">
                    <p className="text-sm font-medium text-on-surface-variant/80 font-plus-jakarta">
                      — {currentQuote.author}
                    </p>
                    <button
                      onClick={handleTTS}
                      title="발음 듣기"
                      className={`flex items-center justify-center w-8 h-8 rounded-full transition-colors border ${
                        isPlaying
                          ? "bg-primary/10 text-primary border-primary/30"
                          : "bg-surface-variant/50 text-on-surface-variant border-outline-variant hover:bg-surface-variant"
                      }`}
                    >
                      <span
                        className="material-symbols-outlined text-[18px]"
                        style={{
                          fontVariationSettings: isPlaying ? "'FILL' 1" : "'FILL' 0",
                        }}
                      >
                        volume_up
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {currentQuote.type === "idiom" && (
                <div className="mb-6 mt-4">
                  <div className="flex items-end justify-between">
                    <p className="text-4xl md:text-5xl font-bold text-on-surface leading-snug tracking-widest flex-1 text-center pl-8">
                      {currentQuote.hanja}
                    </p>
                    <button
                      onClick={handleTTS}
                      title="발음 듣기"
                      className={`flex items-center justify-center shrink-0 w-8 h-8 rounded-full transition-colors border ${
                        isPlaying
                          ? "bg-primary/10 text-primary border-primary/30"
                          : "bg-surface-variant/50 text-on-surface-variant border-outline-variant hover:bg-surface-variant"
                      }`}
                    >
                      <span
                        className="material-symbols-outlined text-[18px]"
                        style={{
                          fontVariationSettings: isPlaying ? "'FILL' 1" : "'FILL' 0",
                        }}
                      >
                        volume_up
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div
                className={`transition-all duration-500 ease-out overflow-hidden ${
                  showTranslation
                    ? "max-h-[250px] opacity-100 mt-6"
                    : "max-h-0 opacity-0 mt-0"
                }`}
              >
                <div className="pt-5 border-t border-outline-variant/50">
                  {currentQuote.type === "zen" && (
                    <p className="text-[15px] font-medium text-on-surface leading-relaxed break-keep">
                      {koreanTranslation}
                    </p>
                  )}
                  {currentQuote.type === "idiom" && (
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-lg font-bold text-on-surface">
                        {currentQuote.hangul}
                      </p>
                      <p className="text-[15px] font-medium text-on-surface leading-relaxed break-keep text-center">
                        {currentQuote.meaning}
                      </p>
                      <p className="text-xs text-on-surface-variant/70 mt-1">
                        {currentQuote.pronunciation}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap justify-between items-center mt-6 pt-2 gap-y-2">
                  <div className="flex gap-4">
                    <label
                      className="flex items-center space-x-1.5 cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={useZenQuotes}
                        onChange={(e) => toggleZenQuotes(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-outline-variant text-primary focus:ring-primary/50 cursor-pointer accent-primary"
                      />
                      <span className="text-[11px] font-medium text-on-surface-variant">
                        ZenQuotes
                      </span>
                    </label>
                    <label
                      className="flex items-center space-x-1.5 cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={useIdioms}
                        onChange={(e) => toggleIdioms(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-outline-variant text-primary focus:ring-primary/50 cursor-pointer accent-primary"
                      />
                      <span className="text-[11px] font-medium text-on-surface-variant">
                        사자성어
                      </span>
                    </label>
                  </div>
                  <label
                    className="flex items-center space-x-1.5 cursor-pointer opacity-60 hover:opacity-100 transition-opacity ml-auto"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={showOnStartup}
                      onChange={(e) => {
                        e.stopPropagation();
                        toggleShowOnStartup(e.target.checked);
                      }}
                      className="w-3.5 h-3.5 rounded border-outline-variant text-primary focus:ring-primary/50 cursor-pointer accent-primary"
                    />
                    <span className="text-[11px] font-medium text-on-surface-variant">
                      시작 시 확인
                    </span>
                  </label>
                </div>
              </div>

              {!showTranslation && (
                <div className="mt-8 text-center opacity-70">
                  <hr className="border-t border-outline-variant/30 w-1/4 mx-auto mb-3" />
                  <p className="text-[11px] font-bold text-primary tracking-wide">
                    TAP
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
