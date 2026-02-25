import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { createConfigVersion, listConfigVersions } from "@/lib/services/homeConfig";
import { fetchHomeConfig } from "@/lib/services/homeConfig";

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try {
    const versions = await listConfigVersions(session.userId);
    return NextResponse.json({ data: versions || [] });
  } catch (error) {
    console.error("[HOME VERSIONS] list error", error);
    return NextResponse.json({ data: [] });
  }
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  try {
    const body = await request.json().catch(() => ({}));
    const note = body?.note || "";
    // 用当前配置创建版本
    const { config } = await fetchHomeConfig(session.userId);
    if (!config) return NextResponse.json({ error: "暂无配置可保存" }, { status: 400 });
    const created = await createConfigVersion(session.userId, config, note);
    return NextResponse.json({ data: created });
  } catch (error) {
    console.error("[HOME VERSIONS] create error", error);
    return NextResponse.json({ error: "创建版本失败" }, { status: 500 });
  }
}
