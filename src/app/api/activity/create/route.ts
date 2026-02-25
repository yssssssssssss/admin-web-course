import { NextResponse } from "next/server";
import { createActivity } from "@/lib/services/community";
import { getSessionUser } from "@/lib/server-session";
import type { Activity } from "@/lib/services/community";

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    // 获取并验证请求体
    const body = await request.json();
    
    // 记录详细请求日志
    console.log("[ACTIVITY CREATE] Request body:", JSON.stringify(body, null, 2));
    
    // 数据验证
    if (!body.title || typeof body.title !== "string" || body.title.trim() === "") {
      return NextResponse.json({ error: "活动标题不能为空" }, { status: 400 });
    }
    
    // 构建活动数据
    const activityData: Activity = {
      ...body,
      user_id: session.userId,
      // 确保必填字段有默认值
      status: body.status || "draft",
      sort_number: body.sort_number || 0,
      // 转换日期格式（如果需要）
      start_at: body.start_at || null,
      end_at: body.end_at || null
    };
    
    // 调用服务层创建活动
    const created = await createActivity(activityData);
    
    // 记录成功日志
    console.log("[ACTIVITY CREATE] Success, created activity:", created.id);
    
    return NextResponse.json({ data: created });
  } catch (error) {
    // 记录详细错误日志
    console.error("[ACTIVITY CREATE] Detailed error:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });
    
    // 返回具体错误信息
    const errorMessage = error instanceof Error ? error.message : "创建活动失败";
    return NextResponse.json(
      { 
        error: errorMessage,
        code: "INTERNAL_ERROR"
      }, 
      { status: 500 }
    );
  }
}