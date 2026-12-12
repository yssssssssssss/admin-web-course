import { NextRequest, NextResponse } from "next/server";
import { updateActivity } from "@/lib/services/community";
import { getSessionUser } from "@/lib/server-session";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const resolved = await params;
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    // 验证活动ID
    if (!resolved.id || resolved.id.trim() === "") {
      return NextResponse.json({ error: "活动ID不能为空" }, { status: 400 });
    }
    
    // 获取并验证请求体
    const body = await request.json();
    
    // 记录详细请求日志
    console.log("[ACTIVITY UPDATE] Request - ID:", resolved.id, "Body:", JSON.stringify(body, null, 2));
    
    // 数据验证
    if (body.title !== undefined && (typeof body.title !== "string" || body.title.trim() === "")) {
      return NextResponse.json({ error: "活动标题不能为空" }, { status: 400 });
    }
    
    // 调用服务层更新活动
    delete body.user_id;
    delete body.id;
    delete body.sort_number;
    const updated = await updateActivity(session.userId, resolved.id, body);
    
    // 记录成功日志
    console.log("[ACTIVITY UPDATE] Success, updated activity:", resolved.id);
    
    return NextResponse.json({ data: updated });
  } catch (error) {
    // 记录详细错误日志
    console.error("[ACTIVITY UPDATE] Detailed error:", {
      id: (await params).id,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });
    
    // 返回具体错误信息
    const errorMessage = error instanceof Error ? error.message : "更新活动失败";
    return NextResponse.json(
      { 
        error: errorMessage,
        code: "INTERNAL_ERROR"
      }, 
      { status: 500 }
    );
  }
}