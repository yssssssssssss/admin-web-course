import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { createProductTag } from "@/lib/services/product-tags";

export async function POST(request: NextRequest) {
    const session = await getSessionUser();
    if (!session) {
        return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    try {
        const body = await request.json();
        const { name } = body;

        if (!name || typeof name !== "string" || !name.trim()) {
            return NextResponse.json({ error: "标签名称不能为空" }, { status: 400 });
        }

        const data = await createProductTag(session.userId, name);
        return NextResponse.json({ success: true, data });
    } catch (err) {
        const message = err instanceof Error ? err.message : "创建失败";
        const status = message.includes("已存在") ? 400 : 500;
        return NextResponse.json({ error: message }, { status });
    }
}
