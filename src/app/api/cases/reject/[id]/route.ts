import { NextRequest, NextResponse } from "next/server";
import { rejectCase } from "@/lib/services/cases";
import { getSessionUser } from "@/lib/server-session";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const resolved = await params;
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const { reason = "" } = await request.json();
    const updated = await rejectCase(resolved.id, session.userId, reason);
    return NextResponse.json({ data: updated });
  } catch (error) {
    console.error("[CASE REJECT] error", error);
    const message = error instanceof Error ? error.message : "驳回案例失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}