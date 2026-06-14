import { NextResponse } from "next/server";
import { listCases } from "@/lib/services/cases";
import { getSessionUser } from "@/lib/server-session";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const data = await listCases(session.userId);
    return NextResponse.json({ data });
  } catch (error) {
    console.error("[CASES LIST] error", error);
    return NextResponse.json({ error: "获取案例列表失败" }, { status: 500 });
  }
}
