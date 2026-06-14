import { NextRequest, NextResponse } from "next/server";
import { updateCase, type CaseRecord } from "@/lib/services/cases";
import { getSessionUser } from "@/lib/server-session";
import { isMissingContentHtmlColumnError, normalizeCaseContent } from "@/lib/case-content";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const resolved = await params;
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const payload = { ...body } as Partial<CaseRecord>;
    if ("content" in body || "content_html" in body) {
      const normalizedContent = normalizeCaseContent(payload.content, payload.content_html);
      payload.content = normalizedContent.content;
      payload.content_html = normalizedContent.content_html;
    }

    try {
      const updated = await updateCase(resolved.id, session.userId, payload);
      return NextResponse.json({ data: updated });
    } catch (error) {
      if (!isMissingContentHtmlColumnError(error)) {
        throw error;
      }

      const fallbackPayload = { ...payload };
      delete fallbackPayload.content_html;
      const updated = await updateCase(resolved.id, session.userId, fallbackPayload);
      return NextResponse.json({
        data: updated,
        warning: "cases 表缺少 content_html 字段，已自动降级为纯文本保存。请尽快执行数据库加字段 SQL。",
      });
    }
  } catch (error) {
    console.error("[CASE UPDATE] error", error);
    const message = error instanceof Error ? error.message : "更新案例失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
