import { NextResponse } from "next/server";
import { createCase } from "@/lib/services/cases";
import { getSessionUser } from "@/lib/server-session";

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const created = await createCase(session.userId, {
      ...body,
      user_name: body.user_name || session.username,
    });
    return NextResponse.json({ data: created });
  } catch (error) {
    console.error("[CASE CREATE] error", error);
    return NextResponse.json({ error: "创建案例失败" }, { status: 500 });
  }
}