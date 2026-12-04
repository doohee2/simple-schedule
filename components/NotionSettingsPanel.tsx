"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchWithSessionRetry } from "@/lib/fetchWithSessionRetry";

interface NotionSettingsPanelProps {
  isActive: boolean;
  isOffline: boolean;
  onClose: () => void;
}

interface NotionDatabaseState {
  configured: boolean;
  connected?: boolean;
  message?: string;
  databaseTitle?: string;
  hasDate?: boolean;
  datePropertyName?: string | null;
  statusProperty?: { id: string; name: string; type: "status" | "select" } | null;
  memoProperty?: { id: string; name: string } | null;
  checkboxProperties?: Array<{ id: string; name: string }>;
}

type DatabasePatchPayload =
  | { action: "INIT_DATE" }
  | { action: "ADD_STATUS" }
  | { action: "ADD_MEMO" }
  | { action: "ADD_CHECKBOX"; name: string }
  | { action: "RENAME_CHECKBOX"; propertyId: string; newName: string };

export default function NotionSettingsPanel({
  isActive,
  isOffline,
  onClose,
}: NotionSettingsPanelProps) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string>("");
  const [databaseId, setDatabaseId] = useState<string>("");
  const [prioritizeToday, setPrioritizeToday] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("notion_prioritize_today") === "true";
    }
    return false;
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const [dbSchema, setDbSchema] = useState<NotionDatabaseState | null>(null);
  const [dbLoading, setDbLoading] = useState<boolean>(false);
  const [dbActionLoading, setDbActionLoading] = useState<boolean>(false);
  const [dbFeedback, setDbFeedback] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);
  const [newCheckboxName, setNewCheckboxName] = useState<string>("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState<string>("");

  const loadDatabaseSchema = useCallback(async () => {
    if (isOffline) return;
    setDbLoading(true);
    try {
      const res = await fetchWithSessionRetry("/api/notion/database");
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setDbSchema(data as NotionDatabaseState);
      } else {
        setDbSchema({
          configured: true,
          connected: false,
          message: data?.error || "노션 데이터베이스 구조를 조회할 수 없습니다.",
        });
      }
    } catch (err) {
      console.error("Failed to fetch notion database schema:", err);
      setDbSchema({
        configured: true,
        connected: false,
        message: "네트워크 오류로 데이터베이스 구조를 조회할 수 없습니다.",
      });
    } finally {
      setDbLoading(false);
    }
  }, [isOffline]);

  useEffect(() => {
    let active = true;
    fetchWithSessionRetry("/api/notion/token")
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          setToken(data.token || "");
          setDatabaseId(data.databaseId || "");
          if (data.token && data.databaseId && !isOffline) {
            await loadDatabaseSchema();
          } else {
            setDbSchema({ configured: false });
          }
        }
      })
      .catch((err) => {
        console.error("Failed to fetch notion token:", err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOffline, loadDatabaseSchema]);

  const handlePrioritizeChange = (checked: boolean) => {
    setPrioritizeToday(checked);
    if (typeof window !== "undefined") {
      localStorage.setItem("notion_prioritize_today", String(checked));
    }
  };

  const handleSave = async () => {
    if (isOffline) return;
    setSaving(true);
    setStatusMsg(null);
    setDbFeedback(null);
    if (typeof window !== "undefined") {
      localStorage.setItem("notion_prioritize_today", String(prioritizeToday));
    }

    try {
      const res = await fetchWithSessionRetry("/api/notion/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          token: token.trim(),
          databaseId: databaseId.trim(),
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setStatusMsg({
          text: "연결 정보(토큰/DB ID)가 저장되었습니다. 아래에서 DB 항목을 관리할 수 있습니다.",
          type: "success",
        });
        queryClient.invalidateQueries({ queryKey: ["notion-habits-summary"] });
        await loadDatabaseSchema();
      } else {
        setStatusMsg({
          text:
            data.error ||
            "저장에 실패했습니다. 환경 변수와 DB 설정을 확인해주세요.",
          type: "error",
        });
      }
    } catch {
      setStatusMsg({ text: "네트워크 오류가 발생했습니다.", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleDatabasePatch = async (
    payload: DatabasePatchPayload,
    successText: string
  ) => {
    if (isOffline || dbActionLoading) return;
    setDbActionLoading(true);
    setDbFeedback(null);

    try {
      const res = await fetchWithSessionRetry("/api/notion/database", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setDbFeedback({
          text: data.error || "노션 데이터베이스 항목 변경에 실패했습니다.",
          type: "error",
        });
        return false;
      }

      setDbSchema(data as NotionDatabaseState);
      setDbFeedback({ text: successText, type: "success" });
      queryClient.invalidateQueries({ queryKey: ["notion-habits-summary"] });
      return true;
    } catch {
      setDbFeedback({
        text: "네트워크 오류가 발생했습니다.",
        type: "error",
      });
      return false;
    } finally {
      setDbActionLoading(false);
    }
  };

  const handleAddCheckbox = async () => {
    const trimmed = newCheckboxName.trim();
    if (!trimmed) {
      setDbFeedback({
        text: "추가할 체크리스트 항목 이름을 입력해 주세요.",
        type: "error",
      });
      return;
    }
    const ok = await handleDatabasePatch(
      { action: "ADD_CHECKBOX", name: trimmed },
      `체크리스트 '${trimmed}' 항목이 추가되었습니다.`
    );
    if (ok) {
      setNewCheckboxName("");
    }
  };

  const handleConfirmRename = async (propertyId: string, oldName: string) => {
    const trimmed = renamingValue.trim();
    if (!trimmed) {
      setDbFeedback({
        text: "변경할 이름을 입력해 주세요.",
        type: "error",
      });
      return;
    }
    if (trimmed === oldName) {
      setRenamingId(null);
      setRenamingValue("");
      return;
    }
    const ok = await handleDatabasePatch(
      { action: "RENAME_CHECKBOX", propertyId, newName: trimmed },
      `'${oldName}' 항목 이름이 '${trimmed}'(으)로 변경되었습니다.`
    );
    if (ok) {
      setRenamingId(null);
      setRenamingValue("");
    }
  };

  return (
    <div
      className={`flex-1 min-h-0 flex-col ${isActive ? "flex" : "hidden"}`}
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        <p className="text-on-surface-variant text-xs sm:text-sm leading-relaxed font-body-sm">
          노션 API의 <strong>프라이빗 통합 액세스 토큰</strong>과 일정을
          동기화할 <strong>데이터베이스 ID</strong>를 함께 입력해 주세요.
        </p>

        <div className="flex flex-col gap-1.5 mt-1">
          <label className="text-xs font-bold text-on-surface flex items-center justify-between">
            <span>노션 액세스 토큰 (Access Token)</span>
            {loading && (
              <span className="text-[11px] text-primary flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px] animate-spin">
                  refresh
                </span>
                조회 중...
              </span>
            )}
          </label>
          <input
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="ntv_... 또는 secret_..."
            disabled={loading || saving || isOffline}
            className="w-full px-3.5 py-2.5 bg-surface-container-lowest border border-outline-variant text-on-surface rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 font-mono transition-all disabled:opacity-50"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-on-surface">
            <span>노션 데이터베이스 ID (Database ID)</span>
          </label>
          <input
            type="text"
            value={databaseId}
            onChange={(e) => setDatabaseId(e.target.value)}
            placeholder="32자리 고유 ID (예: a1b2c3... 또는 URL 내부 ID)"
            disabled={loading || saving || isOffline}
            className="w-full px-3.5 py-2.5 bg-surface-container-lowest border border-outline-variant text-on-surface rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 font-mono transition-all disabled:opacity-50"
          />
        </div>

        <div
          className="flex items-center gap-3 mt-1 p-3.5 bg-surface-container-low border border-outline-variant rounded-xl cursor-pointer select-none hover:bg-surface-variant/50 transition-colors"
          onClick={() => handlePrioritizeChange(!prioritizeToday)}
        >
          <div
            className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors shrink-0 ${
              prioritizeToday
                ? "bg-primary text-on-primary"
                : "border-2 border-outline bg-transparent"
            }`}
          >
            {prioritizeToday && (
              <span className="material-symbols-outlined text-[16px] font-bold">
                check
              </span>
            )}
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-bold text-on-surface">
              오늘 일정 조회 시 노션 우선
            </span>
            <span className="text-[11px] text-on-surface-variant leading-tight">
              &apos;전체 조회&apos; 선택 시 캘린더의 오늘 날짜를 클릭하면 노션
              체크리스트 화면이 기본으로 뜹니다.
            </span>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`p-3 rounded-xl text-xs sm:text-sm font-medium transition-all flex items-center gap-2 ${
              statusMsg.type === "success"
                ? "bg-[#c6f6d5] dark:bg-[#137333]/30 text-[#137333] dark:text-[#c6f6d5]"
                : "bg-error-container/40 text-error"
            }`}
          >
            <span className="material-symbols-outlined text-[18px] shrink-0">
              {statusMsg.type === "success" ? "check_circle" : "error"}
            </span>
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* 데이터베이스 항목 관리 섹션 */}
        <div className="mt-2 pt-3 border-t border-outline-variant flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="material-symbols-outlined text-[18px] text-primary shrink-0">
                view_column
              </span>
              <span className="text-xs font-bold text-on-surface shrink-0">
                데이터베이스 항목 관리
              </span>
              {dbSchema?.connected && dbSchema.databaseTitle && (
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-variant text-on-surface-variant truncate">
                  {dbSchema.databaseTitle}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={loadDatabaseSchema}
              disabled={isOffline || dbLoading || dbActionLoading}
              className="w-7 h-7 flex items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-variant transition-colors disabled:opacity-40"
              title="DB 항목 구조 새로고침"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  dbLoading ? "animate-spin text-primary" : ""
                }`}
              >
                refresh
              </span>
            </button>
          </div>

          {dbLoading && !dbSchema ? (
            <div className="p-4 bg-surface-container-low border border-outline-variant rounded-xl flex items-center justify-center gap-2 text-xs text-on-surface-variant">
              <span className="material-symbols-outlined animate-spin text-[16px] text-primary">
                refresh
              </span>
              <span>DB 항목 구조를 불러오는 중...</span>
            </div>
          ) : !dbSchema?.configured ? (
            <div className="p-3.5 bg-surface-container-low border border-outline-variant rounded-xl text-xs text-on-surface-variant leading-relaxed">
              노션 액세스 토큰과 데이터베이스 ID를 먼저 저장하면 이곳에서 상태,
              메모 및 체크리스트 항목을 추가·수정할 수 있습니다.
            </div>
          ) : !dbSchema.connected ? (
            <div className="p-3 bg-error-container/30 border border-error/25 rounded-xl text-xs text-error leading-relaxed flex items-start gap-2">
              <span className="material-symbols-outlined text-[17px] shrink-0 mt-0.5">
                warning
              </span>
              <span>
                {dbSchema.message || "노션 데이터베이스에 연결할 수 없습니다."}
              </span>
            </div>
          ) : (
            <div className="p-3.5 bg-surface-container-low border border-outline-variant rounded-xl flex flex-col gap-3">
              {/* 날짜 속성 미등록 시 안내 */}
              {!dbSchema.hasDate && (
                <div className="p-2.5 bg-error-container/35 border border-error/25 rounded-lg flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-error">
                    <span className="material-symbols-outlined text-[16px] shrink-0">
                      event_busy
                    </span>
                    <span>날짜 속성이 없습니다</span>
                  </div>
                  <button
                    type="button"
                    disabled={isOffline || dbActionLoading}
                    onClick={() =>
                      handleDatabasePatch(
                        { action: "INIT_DATE" },
                        "'날짜' 속성이 데이터베이스에 추가되었습니다."
                      )
                    }
                    className="px-2.5 py-1 bg-primary text-on-primary rounded-md text-[11px] font-bold hover:opacity-90 disabled:opacity-40 shrink-0"
                  >
                    + 날짜 추가
                  </button>
                </div>
              )}

              {/* 기본 속성 영역 (상태 & 메모) */}
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold text-on-surface-variant">
                  기본 속성 (최대 1개)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {/* 상태 */}
                  <div className="p-2.5 bg-surface border border-outline-variant rounded-lg flex items-center justify-between gap-2">
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-on-surface">
                        상태
                      </span>
                      <span className="text-[10px] text-on-surface-variant truncate">
                        {dbSchema.statusProperty
                          ? `등록됨 (${dbSchema.statusProperty.name})`
                          : "시작 전 / 진행 중 / 완료"}
                      </span>
                    </div>
                    {dbSchema.statusProperty ? (
                      <span className="px-2 py-0.5 rounded-md bg-[#c6f6d5] dark:bg-[#137333]/30 text-[#137333] dark:text-[#c6f6d5] text-[10px] font-bold shrink-0">
                        등록됨
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isOffline || dbActionLoading}
                        onClick={() =>
                          handleDatabasePatch(
                            { action: "ADD_STATUS" },
                            "'상태' 속성(시작 전/진행 중/완료)이 추가되었습니다."
                          )
                        }
                        className="px-2 py-1 bg-primary/10 text-primary border border-primary/30 rounded-md text-[11px] font-bold hover:bg-primary/20 disabled:opacity-40 shrink-0"
                      >
                        + 기본 상태 추가
                      </button>
                    )}
                  </div>

                  {/* 메모 */}
                  <div className="p-2.5 bg-surface border border-outline-variant rounded-lg flex items-center justify-between gap-2">
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-on-surface">
                        메모
                      </span>
                      <span className="text-[10px] text-on-surface-variant truncate">
                        {dbSchema.memoProperty
                          ? `등록됨 (${dbSchema.memoProperty.name})`
                          : "텍스트 코멘트 열"}
                      </span>
                    </div>
                    {dbSchema.memoProperty ? (
                      <span className="px-2 py-0.5 rounded-md bg-[#c6f6d5] dark:bg-[#137333]/30 text-[#137333] dark:text-[#c6f6d5] text-[10px] font-bold shrink-0">
                        등록됨
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isOffline || dbActionLoading}
                        onClick={() =>
                          handleDatabasePatch(
                            { action: "ADD_MEMO" },
                            "'메모' 속성이 추가되었습니다."
                          )
                        }
                        className="px-2 py-1 bg-primary/10 text-primary border border-primary/30 rounded-md text-[11px] font-bold hover:bg-primary/20 disabled:opacity-40 shrink-0"
                      >
                        + 메모 항목 추가
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 체크리스트(Checkbox) 항목 관리 */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-on-surface-variant">
                    체크리스트 항목 (
                    {dbSchema.checkboxProperties?.length || 0}개)
                  </span>
                </div>

                {dbSchema.checkboxProperties &&
                dbSchema.checkboxProperties.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    {dbSchema.checkboxProperties.map((prop) => {
                      const isRenaming = renamingId === prop.id;
                      return (
                        <div
                          key={prop.id}
                          className="px-2.5 py-2 bg-surface border border-outline-variant rounded-lg flex items-center justify-between gap-2"
                        >
                          {isRenaming ? (
                            <div className="flex-1 flex items-center gap-1.5">
                              <input
                                type="text"
                                maxLength={30}
                                value={renamingValue}
                                disabled={isOffline || dbActionLoading}
                                onChange={(e) =>
                                  setRenamingValue(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleConfirmRename(prop.id, prop.name);
                                  } else if (e.key === "Escape") {
                                    setRenamingId(null);
                                    setRenamingValue("");
                                  }
                                }}
                                autoFocus
                                className="flex-1 min-w-0 px-2 py-1 bg-surface-container-lowest border border-primary rounded-md text-xs text-on-surface focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isOffline || dbActionLoading}
                                onClick={() =>
                                  handleConfirmRename(prop.id, prop.name)
                                }
                                className="w-7 h-7 bg-primary text-on-primary rounded-md flex items-center justify-center hover:opacity-90 disabled:opacity-40 shrink-0"
                                title="이름 변경 확인"
                              >
                                <span className="material-symbols-outlined text-[15px]">
                                  check
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={dbActionLoading}
                                onClick={() => {
                                  setRenamingId(null);
                                  setRenamingValue("");
                                }}
                                className="w-7 h-7 bg-surface-variant text-on-surface-variant rounded-md flex items-center justify-center hover:opacity-90 disabled:opacity-40 shrink-0"
                                title="취소"
                              >
                                <span className="material-symbols-outlined text-[15px]">
                                  close
                                </span>
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="material-symbols-outlined text-[16px] text-primary shrink-0">
                                  check_box
                                </span>
                                <span className="text-xs font-medium text-on-surface truncate">
                                  {prop.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={isOffline || dbActionLoading}
                                onClick={() => {
                                  setRenamingId(prop.id);
                                  setRenamingValue(prop.name);
                                  setDbFeedback(null);
                                }}
                                className="px-2 py-1 text-[11px] font-medium text-on-surface-variant hover:text-primary hover:bg-surface-variant rounded-md flex items-center gap-1 transition-colors disabled:opacity-40 shrink-0"
                              >
                                <span className="material-symbols-outlined text-[13px]">
                                  edit
                                </span>
                                <span>이름 변경</span>
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-outline py-1">
                    등록된 체크리스트 항목이 없습니다. 아래에서 새 항목을 추가해
                    보세요.
                  </p>
                )}

                {/* 새 체크리스트 추가 입력 */}
                <div className="flex items-center gap-1.5 mt-0.5">
                  <input
                    type="text"
                    maxLength={30}
                    value={newCheckboxName}
                    disabled={isOffline || dbActionLoading}
                    onChange={(e) => setNewCheckboxName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCheckbox();
                      }
                    }}
                    placeholder="새 체크리스트 항목명 (예: 운동, 독서)"
                    className="flex-1 min-w-0 px-3 py-2 bg-surface border border-outline-variant rounded-lg text-xs text-on-surface placeholder:text-outline-variant focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={
                      isOffline || dbActionLoading || !newCheckboxName.trim()
                    }
                    onClick={handleAddCheckbox}
                    className="h-[34px] px-3 bg-primary text-on-primary rounded-lg text-xs font-bold hover:opacity-90 active:scale-[0.98] transition-all flex items-center gap-1 disabled:opacity-40 shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      add
                    </span>
                    <span>추가</span>
                  </button>
                </div>
              </div>

              {dbFeedback && (
                <div
                  className={`p-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 ${
                    dbFeedback.type === "success"
                      ? "bg-[#c6f6d5] dark:bg-[#137333]/30 text-[#137333] dark:text-[#c6f6d5]"
                      : "bg-error-container/40 text-error"
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0">
                    {dbFeedback.type === "success" ? "check_circle" : "error"}
                  </span>
                  <span>{dbFeedback.text}</span>
                </div>
              )}

              <p className="text-[11px] text-on-surface-variant leading-tight">
                ※ 항목 삭제는 데이터 보호를 위해 노션 앱/웹에서 직접 진행해
                주세요.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 px-5 py-3.5 border-t border-outline-variant bg-surface flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="flex-1 h-11 bg-surface-variant text-on-surface-variant rounded-xl font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50"
        >
          닫기
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={loading || saving || isOffline}
          className="flex-1 h-11 bg-primary text-on-primary rounded-xl font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          {saving ? (
            <>
              <span className="material-symbols-outlined animate-spin text-[18px]">
                refresh
              </span>
              저장 중...
            </>
          ) : (
            "연결 정보 저장"
          )}
        </button>
      </div>
    </div>
  );
}
