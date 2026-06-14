import { NextRequest, NextResponse } from "next/server";
import { deleteCase } from "@/lib/services/cases";
import { getSessionUser } from "@/lib/server-session";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const resolved = await params;
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    await deleteCase(resolved.id, session.userId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[CASE DELETE] error", error);
    const message = error instanceof Error ? error.message : "删除案例失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
