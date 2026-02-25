import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { listProductTags } from "@/lib/services/product-tags";

export async function GET() {
    const session = await getSessionUser();
    if (!session) {
        return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    try {
        const data = await listProductTags(session.userId);
        return NextResponse.json({ success: true, data });
    } catch (err) {
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "获取失败" },
            { status: 500 }
        );
    }
}
