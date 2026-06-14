import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { isMissingContentHtmlColumnError } from "@/lib/case-content";

type CaseSearchItem = {
  id: string;
  title: string;
  content: string;
  content_html?: string | null;
  images: string[];
  user_name: string;
  user_avatar: string;
  created_at?: string;
};

const table = "cases";
const fieldsWithHtml = "id,title,content,content_html,images,user_name,user_avatar,created_at";
const fieldsWithoutHtml = "id,title,content,images,user_name,user_avatar,created_at";
const defaultLimit = 10;
const maxLimit = 20;

const normalizeItems = (rows: unknown[]): CaseSearchItem[] => {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row): row is Record<string, unknown> => !!row && typeof row === "object")
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      title: typeof row.title === "string" ? row.title : "",
      content: typeof row.content === "string" ? row.content : "",
      content_html: typeof row.content_html === "string" ? row.content_html : null,
      images: Array.isArray(row.images) ? row.images.filter((x): x is string => typeof x === "string" && x.length > 0) : [],
      user_name: typeof row.user_name === "string" ? row.user_name : "",
      user_avatar: typeof row.user_avatar === "string" ? row.user_avatar : "",
      created_at: typeof row.created_at === "string" ? row.created_at : undefined,
    }))
    .filter((item) => item.id);
};

const parseLimit = (raw: string | null) => {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return defaultLimit;
  return Math.min(Math.floor(n), maxLimit);
};

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  const limit = parseLimit(request.nextUrl.searchParams.get("limit"));

  try {
    const supabase = getSupabaseServiceClient();
    const queryByFields = async (fields: string): Promise<CaseSearchItem[]> => {
      const makeQuery = () =>
        supabase.from(table).select(fields).eq("target_user_id", session.userId).eq("status", "published");

      if (!q) {
        const { data, error } = await makeQuery().order("created_at", { ascending: false }).limit(limit);
        if (error) throw new Error(error.message);
        return normalizeItems(data as unknown[]);
      }

      const [byUserName, byTitle] = await Promise.all([
        makeQuery().ilike("user_name", `%${q}%`).order("created_at", { ascending: false }).limit(limit),
        makeQuery().ilike("title", `%${q}%`).order("created_at", { ascending: false }).limit(limit),
      ]);
      if (byUserName.error) throw new Error(byUserName.error.message);
      if (byTitle.error) throw new Error(byTitle.error.message);

      const merged = new Map<string, CaseSearchItem>();
      for (const item of [...normalizeItems(byUserName.data as unknown[]), ...normalizeItems(byTitle.data as unknown[])]) {
        merged.set(item.id, item);
      }

      return Array.from(merged.values())
        .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
        .slice(0, limit);
    };

    try {
      const items = await queryByFields(fieldsWithHtml);
      return NextResponse.json({ data: items });
    } catch (error) {
      if (!isMissingContentHtmlColumnError(error)) {
        throw error;
      }

      const items = await queryByFields(fieldsWithoutHtml);
      return NextResponse.json({
        data: items,
        warning: "cases 表缺少 content_html 字段，查询已自动降级。请尽快执行数据库加字段 SQL。",
      });
    }
  } catch (error) {
    console.error("[CASES SEARCH] error", error);
    const message = error instanceof Error ? error.message : "搜索案例失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
