import { NextResponse } from "next/server";
import { fetchHomeConfig, saveHomeConfig, createConfigVersion } from "@/lib/services/homeConfig";
import { getSessionUser } from "@/lib/server-session";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const { config } = await fetchHomeConfig(session.userId);
    return NextResponse.json({ data: config });
  } catch (error) {
    console.error("[HOME CONFIG] fetch error", error);
    return NextResponse.json({ error: "拉取首页配置失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const { config } = await request.json();
    if (!config) {
      return NextResponse.json({ error: "缺少配置数据" }, { status: 400 });
    }

    const result = await saveHomeConfig(config, session.userId);
    try {
      await createConfigVersion(session.userId, config);
    } catch (e) {
      console.warn("[HOME CONFIG] auto version create failed", e);
    }
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("[HOME CONFIG] save error", error);
    return NextResponse.json({ error: "保存首页配置失败" }, { status: 500 });
  }
}
