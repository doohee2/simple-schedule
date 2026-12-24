import { auth } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const patchEventSchema = z.object({
  calendarId: z.string().min(1).optional().default("primary"),
  sourceCalendarId: z.string().min(1).optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  start: z.record(z.string(), z.any()).optional(),
  end: z.record(z.string(), z.any()).optional(),
}).passthrough();

const eventIdSchema = z.string().min(1);

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const session = await auth();
    // @ts-ignore
    if (!session || !session.accessToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { eventId } = await params;
    if (!eventIdSchema.safeParse(eventId).success) {
      return NextResponse.json({ error: "유효하지 않은 일정 ID입니다." }, { status: 400 });
    }

    const bodyRaw = await req.json().catch(() => ({}));
    const parseResult = patchEventSchema.safeParse(bodyRaw);
    if (!parseResult.success) {
      return NextResponse.json({ error: "입력 데이터 형식이 올바르지 않습니다." }, { status: 400 });
    }

    const body = parseResult.data;
    const targetCalendarId = body.calendarId;
    const sourceCalendarId = body.sourceCalendarId || targetCalendarId;
    const needsMove = sourceCalendarId !== targetCalendarId;

    const patchPayload: Record<string, unknown> = {};
    if (body.summary !== undefined) patchPayload.summary = body.summary;
    if (body.description !== undefined) patchPayload.description = body.description;
    if (body.start !== undefined) patchPayload.start = body.start;
    if (body.end !== undefined) patchPayload.end = body.end;

    let latestData: Record<string, unknown> = {};

    // 1. 먼저 원본 캘린더에 내용(제목/메모/시간)을 안전하게 반영
    if (Object.keys(patchPayload).length > 0) {
      const patchRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(sourceCalendarId)}/events/${encodeURIComponent(eventId)}`,
        {
          method: "PATCH",
          headers: {
            // @ts-ignore
            Authorization: `Bearer ${session.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(patchPayload),
        }
      );

      if (!patchRes.ok) {
        const errorText = await patchRes.text();
        console.error("[Calendar PATCH] Google API error:", errorText);
        return NextResponse.json({ error: "일정을 수정할 수 없습니다." }, { status: patchRes.status });
      }

      latestData = await patchRes.json();
    }

    // 2. 캘린더가 변경된 경우 Google Calendar events.move API로 원자적 이동
    if (needsMove) {
      const moveUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(sourceCalendarId)}/events/${encodeURIComponent(eventId)}/move?destination=${encodeURIComponent(targetCalendarId)}`;
      const moveRes = await fetch(moveUrl, {
        method: "POST",
        headers: {
          // @ts-ignore
          Authorization: `Bearer ${session.accessToken}`,
        },
      });

      if (!moveRes.ok) {
        const errorText = await moveRes.text();
        console.error("[Calendar MOVE] Google API error:", errorText);
        return NextResponse.json(
          {
            error:
              "일정 내용은 저장되었으나 선택한 캘린더로 이동할 수 없습니다. (초대 일정이거나 권한이 제한된 일정일 수 있습니다.)",
            updated: true,
            moved: false,
          },
          { status: moveRes.status }
        );
      }

      latestData = await moveRes.json();
    }

    return NextResponse.json({
      ...latestData,
      calendarId: targetCalendarId,
    });
  } catch (error: any) {
    console.error("[Calendar PATCH] Server Error:", error);
    return NextResponse.json({ error: "요청을 처리할 수 없습니다." }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const session = await auth();
    // @ts-ignore
    if (!session || !session.accessToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { eventId } = await params;
    if (!eventIdSchema.safeParse(eventId).success) {
      return NextResponse.json({ error: "유효하지 않은 일정 ID입니다." }, { status: 400 });
    }

    const url = new URL(req.url);
    const calendarId = z.string().safeParse(url.searchParams.get("calendarId") || "primary").data || "primary";

    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
      method: "DELETE",
      headers: {
        // @ts-ignore
        Authorization: `Bearer ${session.accessToken}`,
      },
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.error("[Calendar DELETE] Google API error:", errorText);
      return NextResponse.json({ error: "요청을 처리할 수 없습니다." }, { status: res.status });
    }

    // DELETE on success typically returns empty response (204 No Content)
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[Calendar DELETE] Server Error:", error);
    return NextResponse.json({ error: "요청을 처리할 수 없습니다." }, { status: 500 });
  }
}
