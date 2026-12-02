import { auth } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  ALLOWED_CATEGORY_ICONS,
  CATEGORY_COLOR_KEYS,
  CustomCategory,
  normalizeCategories,
} from "@/types/category";

const TABLE_NAME = "user_schedule_category";

const getSupabaseClient = () => {
  const supabaseUrl = process.env.SUPABASE_URL || "";
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "";

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase 서버 전용 환경 변수(SUPABASE_URL, SUPABASE_ANON_KEY 등)가 설정되지 않았습니다.");
  }

  return createClient(supabaseUrl, supabaseKey);
};

const categoryItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    kind: z.enum(["keyword", "starred"]),
    label: z.string().trim().min(1).max(10),
    keywords: z.array(z.string().trim().min(1).max(20)).max(15),
    icon: z.enum(ALLOWED_CATEGORY_ICONS),
    color: z.enum(CATEGORY_COLOR_KEYS),
    order: z.number().int().min(0).max(50),
    isVisible: z.boolean(),
  })
  .superRefine((item, ctx) => {
    if (item.kind === "keyword" && item.keywords.length < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "키워드 카테고리는 최소 1개의 키워드가 필요합니다.",
      });
    }
    if (item.kind === "starred" && item.keywords.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "관심 카테고리는 키워드를 가질 수 없습니다.",
      });
    }
  });

const categoriesPutSchema = z
  .object({
    categories: z.array(categoryItemSchema).min(1).max(12),
  })
  .superRefine((data, ctx) => {
    const ids = new Set<string>();
    let starredCount = 0;
    for (const item of data.categories) {
      if (ids.has(item.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "중복된 카테고리 ID가 있습니다.",
        });
        return;
      }
      ids.add(item.id);
      if (item.kind === "starred") {
        starredCount += 1;
      }
    }
    if (starredCount > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "관심 카테고리는 최대 1개만 허용됩니다.",
      });
    }
  });

export async function GET() {
  try {
    const session = await auth();
    if (!session || !session.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select("custom_categories")
      .eq("user_email", session.user.email)
      .single();

    if (error && error.code !== "PGRST116") {
      console.error("[Categories GET] Supabase Error:", error);
      return NextResponse.json({ error: "요청을 처리할 수 없습니다." }, { status: 500 });
    }

    const rawCategories = data?.custom_categories;
    const categories: CustomCategory[] | null =
      Array.isArray(rawCategories) && rawCategories.length > 0
        ? normalizeCategories(rawCategories)
        : null;

    return NextResponse.json({ categories });
  } catch (error: unknown) {
    console.error("[Categories GET] Server Error:", error);
    return NextResponse.json({ error: "요청을 처리할 수 없습니다." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await auth();
    if (!session || !session.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const bodyRaw = await req.json().catch(() => ({}));
    const parseResult = categoriesPutSchema.safeParse(bodyRaw);
    if (!parseResult.success) {
      return NextResponse.json({ error: "입력 데이터 형식이 올바르지 않습니다." }, { status: 400 });
    }

    const normalized = normalizeCategories(parseResult.data.categories);

    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(TABLE_NAME)
      .upsert(
        {
          user_email: session.user.email,
          custom_categories: normalized,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_email" }
      );

    if (error) {
      console.error("[Categories PUT] Supabase Error:", error);
      return NextResponse.json({ error: "요청을 처리할 수 없습니다." }, { status: 500 });
    }

    return NextResponse.json({ success: true, categories: normalized });
  } catch (error: unknown) {
    console.error("[Categories PUT] Server Error:", error);
    return NextResponse.json({ error: "요청을 처리할 수 없습니다." }, { status: 500 });
  }
}
