import { NextResponse } from "next/server";
import { createCase, type CaseRecord } from "@/lib/services/cases";
import { getSessionUser } from "@/lib/server-session";
import { isMissingContentHtmlColumnError, normalizeCaseContent } from "@/lib/case-content";

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const normalizedContent = normalizeCaseContent(body?.content, body?.content_html);
    const payload = {
      ...body,
      ...normalizedContent,
      user_name: body.user_name || session.username,
    } as Omit<CaseRecord, "user_id" | "target_user_id">;

    try {
      const created = await createCase(session.userId, payload);
      return NextResponse.json({ data: created });
    } catch (error) {
      if (!isMissingContentHtmlColumnError(error)) {
        throw error;
      }

      const fallbackPayload = { ...payload } as Partial<CaseRecord>;
      delete fallbackPayload.content_html;
      const created = await createCase(
        session.userId,
        fallbackPayload as Omit<CaseRecord, "user_id" | "target_user_id">,
      );
      return NextResponse.json({
        data: created,
        warning: "cases 表缺少 content_html 字段，已自动降级为纯文本保存。请尽快执行数据库加字段 SQL。",
      });
    }
  } catch (error) {
    console.error("[CASE CREATE] error", error);
    const message = error instanceof Error ? error.message : "创建案例失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
