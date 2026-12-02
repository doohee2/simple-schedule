"use client";

import { useState } from "react";
import { useCategories } from "@/hooks/useCategories";
import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_COLOR_STYLES,
  CATEGORY_PRESET_ICONS,
  CategoryColorKey,
  CustomCategory,
  DEFAULT_CATEGORIES,
  getCategoryColorStyle,
} from "@/types/category";

interface CategoryCustomizePanelProps {
  isActive: boolean;
  isOffline: boolean;
  onClose: () => void;
}

interface FormState {
  editingId: string | null;
  label: string;
  keywords: string[];
  keywordInput: string;
  icon: string;
  color: CategoryColorKey;
  error: string | null;
}

const MAX_CATEGORIES = 12;

function createEmptyForm(): FormState {
  return {
    editingId: null,
    label: "",
    keywords: [],
    keywordInput: "",
    icon: CATEGORY_PRESET_ICONS[4], // local_cafe
    color: "pastel-lavender",
    error: null,
  };
}

function createCategoryId(label: string, existingIds: Set<string>): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20);
  const prefix = base || "cat";
  let candidate = `${prefix}-${Date.now().toString(36).slice(-4)}`;
  while (existingIds.has(candidate)) {
    candidate = `${prefix}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return candidate;
}

function mergeKeywords(existing: string[], additions: string[]): string[] {
  const seen = new Set(existing.map((k) => k.toLowerCase()));
  const next = [...existing];
  for (const raw of additions) {
    const trimmed = raw.trim().slice(0, 20);
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    next.push(trimmed);
    if (next.length >= 15) break;
  }
  return next;
}

export default function CategoryCustomizePanel({
  isActive,
  isOffline,
  onClose,
}: CategoryCustomizePanelProps) {
  const { categories, isLoading, isSaving, saveCategories } = useCategories();

  const [draft, setDraft] = useState<CustomCategory[]>(() =>
    categories.map((c) => ({ ...c, keywords: [...c.keywords] }))
  );
  const [viewMode, setViewMode] = useState<"list" | "form">("list");
  const [form, setForm] = useState<FormState>(createEmptyForm);
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const handleMove = (index: number, direction: -1 | 1) => {
    if (isOffline) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draft.length) return;
    const next = [...draft];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setDraft(next.map((item, i) => ({ ...item, order: i })));
    setStatusMsg(null);
  };

  const handleToggleVisible = (id: string) => {
    if (isOffline) return;
    setDraft((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isVisible: !item.isVisible } : item
      )
    );
    setStatusMsg(null);
  };

  const handleDelete = (id: string) => {
    if (isOffline) return;
    const target = draft.find((c) => c.id === id);
    if (!target || target.kind === "starred") return;
    setDraft((prev) =>
      prev
        .filter((item) => item.id !== id)
        .map((item, i) => ({ ...item, order: i }))
    );
    setStatusMsg(null);
  };

  const handleResetDefaults = () => {
    if (isOffline) return;
    if (
      !window.confirm(
        "카테고리를 기본값(점심, 저녁, 휴가, 메모, 관심)으로 초기화할까요?"
      )
    ) {
      return;
    }
    setDraft(DEFAULT_CATEGORIES.map((c) => ({ ...c, keywords: [...c.keywords] })));
    setStatusMsg(null);
  };

  const openAddForm = () => {
    if (isOffline || draft.length >= MAX_CATEGORIES) return;
    setForm(createEmptyForm());
    setViewMode("form");
    setStatusMsg(null);
  };

  const openEditForm = (cat: CustomCategory) => {
    if (isOffline || cat.kind === "starred") return;
    setForm({
      editingId: cat.id,
      label: cat.label,
      keywords: [...cat.keywords],
      keywordInput: "",
      icon: cat.icon,
      color: cat.color,
      error: null,
    });
    setViewMode("form");
    setStatusMsg(null);
  };

  const commitKeywordInput = (rawText: string, currentKeywords: string[]) => {
    const parts = rawText.split(",");
    return mergeKeywords(currentKeywords, parts);
  };

  const handleKeywordInputChange = (value: string) => {
    if (value.includes(",")) {
      const parts = value.split(",");
      const remainder = parts.pop() || "";
      const nextKeywords = mergeKeywords(form.keywords, parts);
      setForm((prev) => ({
        ...prev,
        keywords: nextKeywords,
        keywordInput: remainder,
        error: null,
      }));
    } else {
      setForm((prev) => ({ ...prev, keywordInput: value, error: null }));
    }
  };

  const handleKeywordKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (!form.keywordInput.trim()) return;
      const nextKeywords = commitKeywordInput(form.keywordInput, form.keywords);
      setForm((prev) => ({
        ...prev,
        keywords: nextKeywords,
        keywordInput: "",
        error: null,
      }));
    } else if (
      e.key === "Backspace" &&
      !form.keywordInput &&
      form.keywords.length > 0
    ) {
      setForm((prev) => ({
        ...prev,
        keywords: prev.keywords.slice(0, -1),
      }));
    }
  };

  const handleRemoveKeyword = (kwToRemove: string) => {
    setForm((prev) => ({
      ...prev,
      keywords: prev.keywords.filter((k) => k !== kwToRemove),
      error: null,
    }));
  };

  const handleApplyForm = () => {
    const label = form.label.trim().slice(0, 10);
    if (!label) {
      setForm((prev) => ({ ...prev, error: "버튼 표시명을 입력해 주세요." }));
      return;
    }

    const finalKeywords = form.keywordInput.trim()
      ? commitKeywordInput(form.keywordInput, form.keywords)
      : form.keywords;

    if (finalKeywords.length === 0) {
      setForm((prev) => ({
        ...prev,
        keywords: finalKeywords,
        keywordInput: "",
        error: "자동 매칭 키워드를 최소 1개 이상 입력해 주세요.",
      }));
      return;
    }

    if (form.editingId) {
      setDraft((prev) =>
        prev.map((item) =>
          item.id === form.editingId
            ? {
                ...item,
                label,
                keywords: finalKeywords,
                icon: form.icon,
                color: form.color,
              }
            : item
        )
      );
    } else {
      const existingIds = new Set(draft.map((c) => c.id));
      const newCategory: CustomCategory = {
        id: createCategoryId(label, existingIds),
        kind: "keyword",
        label,
        keywords: finalKeywords,
        icon: form.icon,
        color: form.color,
        order: draft.length,
        isVisible: true,
      };
      setDraft((prev) => [...prev, newCategory]);
    }

    setViewMode("list");
  };

  const handleSaveAll = async () => {
    if (isOffline || isSaving) return;
    setStatusMsg(null);
    try {
      await saveCategories(draft);
      setStatusMsg({
        text: "카테고리 설정이 저장되었습니다!",
        type: "success",
      });
      setTimeout(() => {
        onClose();
      }, 800);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "카테고리 설정 저장에 실패했습니다.";
      setStatusMsg({ text: message, type: "error" });
    }
  };

  if (viewMode === "form") {
    const previewColor = getCategoryColorStyle(form.color);
    const previewLabel = form.label.trim() || "카테고리";
    const previewKeyword =
      form.keywords[0] || form.keywordInput.split(",")[0]?.trim() || previewLabel;

    return (
      <div
        className={`flex-1 min-h-0 flex-col ${isActive ? "flex" : "hidden"}`}
      >
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className="w-8 h-8 flex items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-variant transition-colors"
              title="목록으로 돌아가기"
            >
              <span className="material-symbols-outlined text-[20px]">
                arrow_back
              </span>
            </button>
            <h4 className="text-sm font-bold text-on-surface">
              {form.editingId ? "카테고리 수정" : "새 카테고리 추가"}
            </h4>
          </div>

          {/* 실시간 미리보기 */}
          <div className="p-3 bg-surface-container-low border border-outline-variant rounded-xl flex flex-col gap-2.5">
            <span className="text-[11px] font-bold text-on-surface-variant">
              실시간 미리보기
            </span>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <div className="w-[48px] h-[42px] rounded-md border border-outline-variant bg-surface flex items-center justify-center text-on-surface">
                  <span className="material-symbols-outlined text-[20px]">
                    {form.icon}
                  </span>
                </div>
                <div
                  className={`h-[42px] px-4 rounded-md flex items-center justify-center gap-2 font-bold text-xs ${previewColor.chipSelected}`}
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {form.icon}
                  </span>
                  <span>{previewLabel}</span>
                </div>
              </div>
              <div className="px-2.5 py-1.5 bg-surface border border-outline-variant rounded-md text-[11px] text-on-surface flex items-center gap-1 max-w-full truncate">
                <span
                  className={`${previewColor.inlineBadge} px-1 rounded-sm font-medium`}
                >
                  {previewKeyword}
                </span>
                <span className="truncate">예시 일정</span>
              </div>
            </div>
          </div>

          {/* 버튼 표시명 */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-on-surface flex items-center justify-between">
              <span>버튼 표시명 (라벨)</span>
              <span className="text-[11px] font-normal text-outline">
                {form.label.length}/10자
              </span>
            </label>
            <input
              type="text"
              maxLength={10}
              value={form.label}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  label: e.target.value,
                  error: null,
                }))
              }
              placeholder="예: 운동, 카페, 병원"
              className="w-full px-3.5 py-2 bg-surface-container-lowest border border-outline-variant text-on-surface rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          {/* 자동 매칭 키워드 (태그 입력) */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-on-surface flex items-center justify-between">
              <span>자동 매칭 키워드</span>
              <span className="text-[11px] font-normal text-outline">
                {form.keywords.length}/15개
              </span>
            </label>
            <div className="w-full p-2 bg-surface-container-lowest border border-outline-variant rounded-xl flex flex-wrap items-center gap-1.5 focus-within:ring-2 focus-within:ring-primary/50">
              {form.keywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-surface-variant text-on-surface rounded-md text-xs font-medium"
                >
                  <span>{kw}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveKeyword(kw)}
                    className="text-outline hover:text-error flex items-center justify-center"
                    title="키워드 삭제"
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      close
                    </span>
                  </button>
                </span>
              ))}
              <input
                type="text"
                maxLength={20}
                value={form.keywordInput}
                onChange={(e) => handleKeywordInputChange(e.target.value)}
                onKeyDown={handleKeywordKeyDown}
                placeholder={
                  form.keywords.length === 0
                    ? "키워드 입력 후 쉼표(,) 또는 Enter"
                    : "추가 입력..."
                }
                className="flex-1 min-w-[120px] px-1.5 py-1 bg-transparent text-sm text-on-surface focus:outline-none"
              />
            </div>
            <p className="text-[11px] text-on-surface-variant">
              첫 번째 키워드가 일정 추가 시 제목 앞에 자동 입력됩니다.
            </p>
          </div>

          {/* 아이콘 선택 */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-on-surface">아이콘</label>
            <div className="grid grid-cols-8 gap-1.5">
              {CATEGORY_PRESET_ICONS.map((iconName) => {
                const selected = form.icon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, icon: iconName }))
                    }
                    className={`h-9 rounded-md border flex items-center justify-center transition-all ${
                      selected
                        ? "bg-primary/15 border-primary text-primary ring-1 ring-primary/40"
                        : "bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-variant/60"
                    }`}
                    title={iconName}
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {iconName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 컬러 팔레트 선택 */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-on-surface">색상</label>
            <div className="grid grid-cols-4 gap-2">
              {CATEGORY_COLOR_KEYS.map((colorKey) => {
                const style = CATEGORY_COLOR_STYLES[colorKey];
                const selected = form.color === colorKey;
                return (
                  <button
                    key={colorKey}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, color: colorKey }))
                    }
                    className={`h-9 px-2 rounded-md border flex items-center justify-center gap-1 text-xs font-semibold transition-all ${
                      style.swatch
                    } ${
                      selected
                        ? "border-primary ring-2 ring-primary/50"
                        : "border-outline-variant/60 hover:brightness-95"
                    }`}
                  >
                    {selected && (
                      <span className="material-symbols-outlined text-[15px]">
                        check
                      </span>
                    )}
                    <span>{style.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {form.error && (
            <div className="p-2.5 rounded-xl bg-error-container/40 text-error text-xs font-medium flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">
                error
              </span>
              <span>{form.error}</span>
            </div>
          )}
        </div>

        <div className="shrink-0 px-5 py-3.5 border-t border-outline-variant bg-surface flex items-center gap-3">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className="flex-1 h-11 bg-surface-variant text-on-surface-variant rounded-xl font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleApplyForm}
            className="flex-1 h-11 bg-primary text-on-primary rounded-xl font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all"
          >
            적용
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex-1 min-h-0 flex-col ${isActive ? "flex" : "hidden"}`}
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-on-surface-variant leading-snug">
            위쪽 순서일수록 달력 색상 매칭 및 종일 일정 정렬 우선순위가
            높습니다.
          </p>
          {isLoading && (
            <span className="material-symbols-outlined animate-spin text-[16px] text-primary shrink-0">
              refresh
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {draft.map((cat, index) => {
            const colorStyle = getCategoryColorStyle(cat.color);
            const isStarred = cat.kind === "starred";
            return (
              <div
                key={cat.id}
                className={`p-2.5 border border-outline-variant rounded-xl bg-surface-container-lowest flex items-center gap-2 transition-opacity ${
                  !cat.isVisible ? "opacity-55" : ""
                }`}
              >
                {/* 순서 이동 */}
                <div className="flex flex-col shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMove(index, -1)}
                    disabled={isOffline || index === 0}
                    className="w-6 h-5 flex items-center justify-center text-on-surface-variant hover:text-primary disabled:opacity-25"
                    title="위로 이동"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      arrow_upward
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(index, 1)}
                    disabled={isOffline || index === draft.length - 1}
                    className="w-6 h-5 flex items-center justify-center text-on-surface-variant hover:text-primary disabled:opacity-25"
                    title="아래로 이동"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      arrow_downward
                    </span>
                  </button>
                </div>

                {/* 아이콘 + 컬러 */}
                <div
                  className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${colorStyle.swatch}`}
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {cat.icon}
                  </span>
                </div>

                {/* 라벨 및 키워드 */}
                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-on-surface truncate">
                      {cat.label}
                    </span>
                    {isStarred && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-surface-variant text-on-surface-variant font-medium shrink-0">
                        즐겨찾기 캘린더
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-on-surface-variant truncate">
                    {isStarred
                      ? "별표(★) 표시한 캘린더 일정 모아보기"
                      : cat.keywords.join(", ")}
                  </span>
                </div>

                {/* 노출 토글 */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={cat.isVisible}
                  onClick={() => handleToggleVisible(cat.id)}
                  disabled={isOffline}
                  className={`w-9 h-5 rounded-[999px] p-0.5 transition-colors shrink-0 flex items-center disabled:opacity-40 ${
                    cat.isVisible ? "bg-primary justify-end" : "bg-outline-variant justify-start"
                  }`}
                  title={cat.isVisible ? "필터 바에 표시 중" : "숨김"}
                >
                  <span className="w-4 h-4 rounded-[999px] bg-surface shadow-xs" />
                </button>

                {/* 수정 / 삭제 */}
                {!isStarred ? (
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(cat)}
                      disabled={isOffline}
                      className="w-7 h-7 flex items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-variant hover:text-primary disabled:opacity-30"
                      title="수정"
                    >
                      <span className="material-symbols-outlined text-[17px]">
                        edit
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(cat.id)}
                      disabled={isOffline}
                      className="w-7 h-7 flex items-center justify-center rounded-md text-on-surface-variant hover:bg-error-container/50 hover:text-error disabled:opacity-30"
                      title="삭제"
                    >
                      <span className="material-symbols-outlined text-[17px]">
                        delete
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="w-14 shrink-0" />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={openAddForm}
            disabled={isOffline || draft.length >= MAX_CATEGORIES}
            className="flex-1 h-10 border border-dashed border-primary/60 text-primary rounded-xl text-xs font-bold flex items-center justify-center gap-1 hover:bg-primary/5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[17px]">add</span>
            <span>
              새 카테고리 추가 ({draft.length}/{MAX_CATEGORIES})
            </span>
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={isOffline}
            className="h-10 px-3 bg-surface-variant text-on-surface-variant rounded-xl text-xs font-bold hover:opacity-85 transition-opacity disabled:opacity-40"
            title="기본값으로 초기화"
          >
            초기화
          </button>
        </div>

        {statusMsg && (
          <div
            className={`p-3 rounded-xl text-xs sm:text-sm font-medium transition-all flex items-center gap-2 ${
              statusMsg.type === "success"
                ? "bg-[#c6f6d5] dark:bg-[#137333]/30 text-[#137333] dark:text-[#c6f6d5]"
                : "bg-error-container/40 text-error"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">
              {statusMsg.type === "success" ? "check_circle" : "error"}
            </span>
            <span>{statusMsg.text}</span>
          </div>
        )}
      </div>

      <div className="shrink-0 px-5 py-3.5 border-t border-outline-variant bg-surface flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="flex-1 h-11 bg-surface-variant text-on-surface-variant rounded-xl font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50"
        >
          취소
        </button>
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={isOffline || isSaving}
          className="flex-1 h-11 bg-primary text-on-primary rounded-xl font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <span className="material-symbols-outlined animate-spin text-[18px]">
                refresh
              </span>
              저장 중...
            </>
          ) : (
            "저장"
          )}
        </button>
      </div>
    </div>
  );
}
