import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { canAccessUserBonus } from "@/lib/feature-access";

type UserBonusRow = {
  user_id: string;
  user_name: string | null;
  phone: string | null;
  app_id: string | null;
  role: string | null;
  user_score: number | null;
  img_score: number | null;
};

const SEARCH_LIMIT = 50;
const SELECT_FIELDS = "user_id,user_name,phone,app_id,role,user_score,img_score";

function sortRows(rows: UserBonusRow[]) {
  return rows.sort((left, right) => {
    const byName = (left.user_name ?? "").localeCompare(right.user_name ?? "", "zh-CN");
    if (byName !== 0) return byName;

    const byPhone = (left.phone ?? "").localeCompare(right.phone ?? "", "zh-CN");
    if (byPhone !== 0) return byPhone;

    return (left.app_id ?? "").localeCompare(right.app_id ?? "", "zh-CN");
  });
}

export async function GET(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }
    if (!canAccessUserBonus(session)) {
      return NextResponse.json({ error: "无权访问" }, { status: 403 });
    }

    const keyword = new URL(request.url).searchParams.get("keyword")?.trim() ?? "";
    if (!keyword) {
      return NextResponse.json([]);
    }

    const supabase = getSupabaseServiceClient();
    const likePattern = `%${keyword}%`;

    const [byNameResult, byPhoneResult] = await Promise.all([
      supabase
        .from("users")
        .select(SELECT_FIELDS)
        .ilike("user_name", likePattern)
        .limit(SEARCH_LIMIT),
      supabase
        .from("users")
        .select(SELECT_FIELDS)
        .ilike("phone", likePattern)
        .limit(SEARCH_LIMIT),
    ]);

    if (byNameResult.error) {
      console.error("[USER BONUS SEARCH] search by user_name failed:", byNameResult.error);
      return NextResponse.json({ error: "搜索用户失败" }, { status: 500 });
    }
    if (byPhoneResult.error) {
      console.error("[USER BONUS SEARCH] search by phone failed:", byPhoneResult.error);
      return NextResponse.json({ error: "搜索用户失败" }, { status: 500 });
    }

    const merged = new Map<string, UserBonusRow>();
    for (const row of [...(byNameResult.data ?? []), ...(byPhoneResult.data ?? [])]) {
      merged.set(row.user_id, row);
    }

    return NextResponse.json(sortRows([...merged.values()]));
  } catch (error) {
    console.error("[USER BONUS SEARCH] unexpected error:", error);
    return NextResponse.json({ error: "服务器错误" }, { status: 500 });
  }
}
