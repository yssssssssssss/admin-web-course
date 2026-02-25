import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { deleteProductTag } from "@/lib/services/product-tags";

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
        await deleteProductTag(session.userId, id);
        return NextResponse.json({ success: true });
    } catch (err) {
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "删除失败" },
            { status: 500 }
        );
    }
}
