import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { getShareName, saveShareName, NAME_MAX_LENGTH } from "@/lib/services/shareSettings";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const name = await getShareName(session.userId);
    return NextResponse.json({ data: { name } });
  } catch (error) {
    console.error("[SHARE SETTINGS] get error", error);
    return NextResponse.json({ error: "读取分享设置失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { name?: unknown };
    const input = typeof body.name === "string" ? body.name : "";

    if (input.length > NAME_MAX_LENGTH) {
      return NextResponse.json({ error: `长度不能超过 ${NAME_MAX_LENGTH}` }, { status: 400 });
    }

    const name = await saveShareName(session.userId, input);
    return NextResponse.json({ data: { name } });
  } catch (error) {
    console.error("[SHARE SETTINGS] save error", error);
    return NextResponse.json({ error: "保存分享设置失败" }, { status: 500 });
  }
}
