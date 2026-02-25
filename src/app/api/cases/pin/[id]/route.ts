import { NextRequest, NextResponse } from "next/server";
import { pinCase, unpinCase } from "@/lib/services/cases";
import { getSessionUser } from "@/lib/server-session";

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getSessionUser();
    if (!session) {
        return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    try {
        const { id } = await params;
        const body = await request.json();
        const { action } = body; // 'pin' or 'unpin'

        if (action === 'pin') {
            const data = await pinCase(id, session.userId);
            return NextResponse.json({ success: true, data });
        } else if (action === 'unpin') {
            const data = await unpinCase(id, session.userId);
            return NextResponse.json({ success: true, data });
        } else {
            return NextResponse.json({ error: "无效的操作" }, { status: 400 });
        }
    } catch (err) {
        console.error("[CASE PIN] error", err);
        const message = err instanceof Error ? err.message : "操作失败";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
