import { auth } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const NOTION_API_VERSION = "2022-06-28";

const getSupabaseClient = () => {
  const supabaseUrl = process.env.SUPABASE_URL || "";
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "";

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Supabase 서버 전용 환경 변수(SUPABASE_URL, SUPABASE_ANON_KEY 등)가 설정되지 않았습니다."
    );
  }

  return createClient(supabaseUrl, supabaseKey);
};

const cleanDatabaseId = (id?: string) => {
  if (!id) return "";
  let clean = id.trim();
  if (clean.includes("?")) {
    clean = clean.split("?")[0];
  }
  if (clean.includes("/")) {
    const parts = clean.split("/");
    clean = parts[parts.length - 1];
  }
  return clean.replace(/[^a-zA-Z0-9-]/g, "");
};

interface NotionDatabasePropertyRaw {
  id: string;
  name?: string;
  type: string;
}

interface NotionDatabaseRaw {
  title?: Array<{ plain_text?: string }>;
  properties?: Record<string, NotionDatabasePropertyRaw>;
}

export interface ParsedDatabaseSchema {
  databaseTitle: string;
  hasDate: boolean;
  datePropertyName: string | null;
  statusProperty: { id: string; name: string; type: "status" | "select" } | null;
  memoProperty: { id: string; name: string } | null;
  checkboxProperties: Array<{ id: string; name: string }>;
}

function parseDatabaseSchema(dbJson: NotionDatabaseRaw): ParsedDatabaseSchema {
  const databaseTitle = Array.isArray(dbJson.title)
    ? dbJson.title.map((t) => t.plain_text || "").join("").trim()
    : "";

  const schemaProps = dbJson.properties || {};
  const entries = Object.entries(schemaProps);

  let datePropertyName: string | null = null;
  if (schemaProps["날짜"]?.type === "date") {
    datePropertyName = "날짜";
  } else {
    for (const [name, prop] of entries) {
      if (prop.type === "date") {
        datePropertyName = name;
        break;
      }
    }
  }

  let statusProperty: { id: string; name: string; type: "status" | "select" } | null = null;
  for (const [name, prop] of entries) {
    if (prop.type === "status") {
      statusProperty = { id: prop.id, name, type: "status" };
      break;
    }
  }
  if (!statusProperty && schemaProps["상태"]?.type === "select") {
    statusProperty = {
      id: schemaProps["상태"].id,
      name: "상태",
      type: "select",
    };
  }

  let memoProperty: { id: string; name: string } | null = null;
  if (schemaProps["메모"]?.type === "rich_text") {
    memoProperty = { id: schemaProps["메모"].id, name: "메모" };
  } else {
    for (const [name, prop] of entries) {
      if (prop.type === "rich_text") {
        memoProperty = { id: prop.id, name };
        break;
      }
    }
  }

  const checkboxProperties = entries
    .filter(([, prop]) => prop.type === "checkbox")
    .map(([name, prop]) => ({ id: prop.id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));

  return {
    databaseTitle,
    hasDate: Boolean(datePropertyName),
    datePropertyName,
    statusProperty,
    memoProperty,
    checkboxProperties,
  };
}

function getNotionErrorMessage(status: number, databaseId: string): string {
  if (status === 404) {
    return `[상태: 404 Not Found] 노션 API가 해당 데이터베이스에 접근할 수 없습니다. 노션 DB 페이지 우측 상단 '•••' → '연결(Add connections)'에서 통합(Bot)을 추가하고 ID(${databaseId})를 확인해 주세요.`;
  }
  if (status === 401) {
    return "[상태: 401 Unauthorized] 노션 액세스 토큰 인증에 실패했습니다. 시크릿 토큰(ntn_... 또는 secret_...)을 다시 확인해 주세요.";
  }
  return `노션 데이터베이스에 접근할 수 없습니다 (상태: ${status}). 토큰 및 데이터베이스 ID를 확인해 주세요.`;
}

const patchDatabaseSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("INIT_DATE"),
  }),
  z.object({
    action: z.literal("ADD_STATUS"),
  }),
  z.object({
    action: z.literal("ADD_MEMO"),
  }),
  z.object({
    action: z.literal("ADD_CHECKBOX"),
    name: z.string().trim().min(1).max(30),
  }),
  z.object({
    action: z.literal("RENAME_CHECKBOX"),
    propertyId: z.string().trim().min(1).max(100),
    newName: z.string().trim().min(1).max(30),
  }),
]);

async function getUserNotionConfig(email: string) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("user_notion_tokens")
    .select("access_token, database_id")
    .eq("user_email", email)
    .single();

  if (error && error.code !== "PGRST116") {
    throw error;
  }

  const token = (data?.access_token || "").trim();
  const databaseId = cleanDatabaseId(data?.database_id);
  return { token, databaseId };
}

export async function GET() {
  try {
    const session = await auth();
    if (!session || !session.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { token, databaseId } = await getUserNotionConfig(session.user.email);
    if (!token || !databaseId) {
      return NextResponse.json({ configured: false });
    }

    const dbRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_API_VERSION,
        "Content-Type": "application/json",
      },
    });

    if (!dbRes.ok) {
      const errText = await dbRes.text();
      console.error("[Notion Database GET] Error:", dbRes.status, errText);
      return NextResponse.json({
        configured: true,
        connected: false,
        message: getNotionErrorMessage(dbRes.status, databaseId),
      });
    }

    const dbJson = (await dbRes.json()) as NotionDatabaseRaw;
    return NextResponse.json({
      configured: true,
      connected: true,
      ...parseDatabaseSchema(dbJson),
    });
  } catch (error: unknown) {
    console.error("[Notion Database GET] Server Error:", error);
    return NextResponse.json(
      { error: "요청을 처리할 수 없습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    if (!session || !session.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const bodyRaw = await req.json().catch(() => ({}));
    const parseResult = patchDatabaseSchema.safeParse(bodyRaw);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: "입력 데이터 형식이 올바르지 않습니다." },
        { status: 400 }
      );
    }

    const { token, databaseId } = await getUserNotionConfig(session.user.email);
    if (!token || !databaseId) {
      return NextResponse.json(
        { error: "노션 토큰과 데이터베이스 ID를 먼저 저장해 주세요." },
        { status: 400 }
      );
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      "Notion-Version": NOTION_API_VERSION,
      "Content-Type": "application/json",
    };

    const dbRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}`, {
      method: "GET",
      headers,
    });

    if (!dbRes.ok) {
      const errText = await dbRes.text();
      console.error("[Notion Database PATCH Fetch] Error:", dbRes.status, errText);
      const status =
        dbRes.status === 401 || dbRes.status === 404 ? dbRes.status : 500;
      return NextResponse.json(
        { error: getNotionErrorMessage(dbRes.status, databaseId) },
        { status }
      );
    }

    const dbJson = (await dbRes.json()) as NotionDatabaseRaw;
    const schemaProps = dbJson.properties || {};
    const parsed = parseDatabaseSchema(dbJson);
    const existingNamesLower = new Set(
      Object.keys(schemaProps).map((k) => k.trim().toLowerCase())
    );

    const payload = parseResult.data;
    const propertiesToPatch: Record<string, unknown> = {};

    const ensureDateProperty = () => {
      if (!parsed.hasDate && !existingNamesLower.has("날짜")) {
        propertiesToPatch["날짜"] = { date: {} };
      }
    };

    if (payload.action === "INIT_DATE") {
      if (parsed.hasDate || existingNamesLower.has("날짜")) {
        return NextResponse.json(
          { error: "이미 날짜 속성이 등록되어 있습니다." },
          { status: 400 }
        );
      }
      propertiesToPatch["날짜"] = { date: {} };
    } else if (payload.action === "ADD_STATUS") {
      if (parsed.statusProperty || existingNamesLower.has("상태")) {
        return NextResponse.json(
          { error: "이미 상태 속성이 등록되어 있습니다." },
          { status: 400 }
        );
      }
      // Notion API 2022-06-28 does not support configuring status options via PATCH;
      // select("상태") is fully supported by MonthCalendar & NotionHabitChecklist.
      propertiesToPatch["상태"] = {
        select: {
          options: [
            { name: "시작 전", color: "gray" },
            { name: "진행 중", color: "blue" },
            { name: "완료", color: "green" },
          ],
        },
      };
      ensureDateProperty();
    } else if (payload.action === "ADD_MEMO") {
      if (parsed.memoProperty || existingNamesLower.has("메모")) {
        return NextResponse.json(
          { error: "이미 메모 속성이 등록되어 있습니다." },
          { status: 400 }
        );
      }
      propertiesToPatch["메모"] = { rich_text: {} };
      ensureDateProperty();
    } else if (payload.action === "ADD_CHECKBOX") {
      if (existingNamesLower.has(payload.name.toLowerCase())) {
        return NextResponse.json(
          { error: "이미 같은 이름의 항목이 존재합니다." },
          { status: 400 }
        );
      }
      propertiesToPatch[payload.name] = { checkbox: {} };
      ensureDateProperty();
    } else if (payload.action === "RENAME_CHECKBOX") {
      const targetEntry = Object.entries(schemaProps).find(
        ([, prop]) => prop.id === payload.propertyId && prop.type === "checkbox"
      );
      if (!targetEntry) {
        return NextResponse.json(
          { error: "대상 체크리스트 항목을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      const [existingName] = targetEntry;
      if (existingName === payload.newName) {
        return NextResponse.json({
          success: true,
          configured: true,
          connected: true,
          ...parsed,
        });
      }

      if (
        existingName.toLowerCase() !== payload.newName.toLowerCase() &&
        existingNamesLower.has(payload.newName.toLowerCase())
      ) {
        return NextResponse.json(
          { error: "이미 같은 이름의 항목이 존재합니다." },
          { status: 400 }
        );
      }

      propertiesToPatch[payload.propertyId] = { name: payload.newName };
    }

    const patchRes = await fetch(
      `https://api.notion.com/v1/databases/${databaseId}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ properties: propertiesToPatch }),
      }
    );

    if (!patchRes.ok) {
      const errText = await patchRes.text();
      console.error("[Notion Database PATCH] Error:", patchRes.status, errText);
      return NextResponse.json(
        { error: "요청을 처리할 수 없습니다." },
        { status: 500 }
      );
    }

    const updatedDbJson = (await patchRes.json()) as NotionDatabaseRaw;
    return NextResponse.json({
      success: true,
      configured: true,
      connected: true,
      ...parseDatabaseSchema(updatedDbJson),
    });
  } catch (error: unknown) {
    console.error("[Notion Database PATCH] Server Error:", error);
    return NextResponse.json(
      { error: "요청을 처리할 수 없습니다." },
      { status: 500 }
    );
  }
}
