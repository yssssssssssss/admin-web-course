import { NextRequest, NextResponse } from "next/server";
import { deleteActivity } from "@/lib/services/community";
import { getSessionUser } from "@/lib/server-session";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const resolved = await params;
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    if (!await deleteActivity(session.userId, resolved.id)) {
      return NextResponse.json({ error: "活动不存在" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[ACTIVITY DELETE] error", error);
    return NextResponse.json({ error: "删除活动失败" }, { status: 500 });
  }
}