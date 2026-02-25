import { NextRequest, NextResponse } from "next/server";
import { updateCase } from "@/lib/services/cases";
import { getSessionUser } from "@/lib/server-session";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const resolved = await params;
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const updated = await updateCase(resolved.id, session.userId, body);
    return NextResponse.json({ data: updated });
  } catch (error) {
    console.error("[CASE UPDATE] error", error);
    const message = error instanceof Error ? error.message : "更新案例失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}