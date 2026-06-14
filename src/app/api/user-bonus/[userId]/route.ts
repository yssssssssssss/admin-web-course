import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { canAccessUserBonus } from "@/lib/feature-access";

type RouteContext = {
  params: Promise<{
    userId: string;
  }>;
};

type UpdatePayload = {
  user_score: unknown;
  img_score: unknown;
  role: unknown;
};

function parseIntegerField(value: unknown, fieldName: string): number {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^-?\d+$/.test(trimmed)) {
      return Number.parseInt(trimmed, 10);
    }
  }

  throw new Error(`${fieldName} 必须是整数`);
}

function parseRole(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("role 必须是字符串");
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error("role 不能为空");
  }
  if (trimmed.length > 50) {
    throw new Error("role 长度不能超过 50 个字符");
  }

  return trimmed;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }
    if (!canAccessUserBonus(session)) {
      return NextResponse.json({ error: "无权访问" }, { status: 403 });
    }

    const { userId } = await params;
    if (!userId) {
      return NextResponse.json({ error: "缺少用户 ID" }, { status: 400 });
    }

    const body = (await request.json().catch(() => null)) as UpdatePayload | null;
    if (!body) {
      return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
    }

    const userScore = parseIntegerField(body.user_score, "user_score");
    const imgScore = parseIntegerField(body.img_score, "img_score");
    const role = parseRole(body.role);

    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("users")
      .update({
        user_score: userScore,
        img_score: imgScore,
        role,
      })
      .eq("user_id", userId)
      .select("user_id,user_name,phone,app_id,role,user_score,img_score")
      .maybeSingle();

    if (error) {
      console.error("[USER BONUS UPDATE] update failed:", error);
      return NextResponse.json({ error: "更新失败" }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "未找到对应用户" }, { status: 404 });
    }

    return NextResponse.json({ data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "服务器错误";
    const status = message.includes("必须") || message.includes("不能为空") || message.includes("不能超过") ? 400 : 500;
    if (status === 500) {
      console.error("[USER BONUS UPDATE] unexpected error:", error);
    }
    return NextResponse.json({ error: message }, { status });
  }
}
