import { NextResponse } from "next/server";
import { isJsonObject } from "@/lib/strict_json";
import { errorMessage } from "@/lib/error-message";
import { isUuid } from "@/lib/course-access";
import { getSessionUser } from "@/lib/server-session";
import { getSupabaseServiceClient } from "@/lib/supabase";
import { analyzeImageToStrictJson } from "@/lib/image_analyze";

export const runtime = "nodejs";

const STYLE_LABELS = ["自然型", "优雅型", "浪漫型", "戏剧型", "古典型", "少年型", "少女型", "前卫型"] as const;
const SEASONS = ["春", "夏", "秋", "冬"] as const;
const SCENE_LABELS = [
  "日常通勤、休闲职场",
  "行业峰会、公开演讲、讲课",
  "艺术看展、下午茶、文化艺术沙龙",
  "商务酒会、社交宴会",
  "周末漫步、城市微度假、朋友休闲小聚",
] as const;
const AI_PROMPT_VERSION = 5;

const clean = (value: unknown) => (typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim());

const asStringArray = (value: unknown) => {
  if (!Array.isArray(value)) return [];
  return value.map(clean).filter(Boolean);
};

const filterAllowed = (values: string[], allowed: readonly string[]) => values.filter((v) => allowed.includes(v));

const STYLE_ALIASES: Record<(typeof STYLE_LABELS)[number], string[]> = {
  自然型: ["自然型", "自然风", "自然系", "natural"],
  优雅型: ["优雅型", "优雅风", "优雅系", "elegant"],
  浪漫型: ["浪漫型", "浪漫风", "浪漫系", "romantic"],
  戏剧型: ["戏剧型", "戏剧风", "戏剧系", "dramatic"],
  古典型: ["古典型", "古典风", "古典系", "classic"],
  少年型: ["少年型", "少年风", "中性少年", "boyish"],
  少女型: ["少女型", "少女风", "甜美少女", "girlish"],
  前卫型: ["前卫型", "前卫风", "先锋风", "avant-garde", "avantgarde"],
};

const splitByCommonDelimiters = (value: string) =>
  clean(value)
    .split(/[\s,，、;；/|]+/g)
    .map((item) => clean(item))
    .filter(Boolean);

const normalizeStyleLabels = (input: unknown) => {
  const rawItems = Array.isArray(input) ? asStringArray(input) : splitByCommonDelimiters(clean(input));
  if (rawItems.length === 0) return [];

  const out = new Set<string>();
  for (const raw of rawItems) {
    for (const label of STYLE_LABELS) {
      const aliases = STYLE_ALIASES[label];
      const hit = aliases.some((alias) => raw === alias || raw.includes(alias));
      if (hit) out.add(label);
    }
  }
  return Array.from(out);
};

const SCENE_ALIASES: Record<(typeof SCENE_LABELS)[number], string[]> = {
  "日常通勤、休闲职场": ["日常通勤", "休闲职场", "通勤", "职场"],
  "行业峰会、公开演讲、讲课": ["行业峰会", "公开演讲", "讲课", "授课"],
  "艺术看展、下午茶、文化艺术沙龙": ["艺术看展", "下午茶", "文化艺术沙龙", "看展", "沙龙"],
  "商务酒会、社交宴会": ["商务酒会", "社交宴会", "酒会", "宴会"],
  "周末漫步、城市微度假、朋友休闲小聚": ["周末漫步", "城市微度假", "朋友休闲小聚", "周末", "微度假", "小聚"],
};

const normalizeSceneLabels = (input: unknown) => {
  const rawItems = Array.isArray(input) ? asStringArray(input) : splitByCommonDelimiters(clean(input));
  if (rawItems.length === 0) return [];

  const out = new Set<string>();
  for (const raw of rawItems) {
    for (const label of SCENE_LABELS) {
      const aliases = SCENE_ALIASES[label];
      const hit = aliases.some((alias) => raw === alias || raw.includes(alias));
      if (hit) out.add(label);
    }
  }
  return Array.from(out);
};

const normalizeSeasonLabels = (input: unknown) => {
  const rawItems = Array.isArray(input) ? asStringArray(input) : splitByCommonDelimiters(clean(input));
  const out = new Set<string>();
  for (const raw of rawItems) {
    for (const season of SEASONS) {
      if (raw === season || raw.includes(season)) out.add(season);
    }
  }
  return Array.from(out);
};

const stripLeadingLabel = (value: unknown, labels: string[]) => {
  let out = clean(value);
  if (!out) return "";
  for (const label of labels) {
    const variants = [
      `${label}：`,
      `${label}:`,
      `${label} :`,
      `${label} ：`,
    ];
    for (const v of variants) {
      if (out.startsWith(v)) {
        out = out.slice(v.length).trim();
        break;
      }
    }
  }
  return out;
};

const buildAnalyzePrompt = () => {
  const styleList = STYLE_LABELS.join("、");
  const seasonList = SEASONS.join("｜");
  const sceneList = SCENE_LABELS.join("｜");
  return [
    "你是资深时尚造型师兼服装分析助手。请根据给定图片，严格输出 JSON，不要输出任何多余文字。",
    "",
    "要求：",
    '1) 只输出一个 JSON 对象，字段固定为: prompt_top,prompt_top1,prompt_top2,prompt_bottom,prompt_shoes,prompt_accessories,prompt_scene,style_summary,character_style,suitable_scenes,suitable_seasons,notes',
    "2) 仅分析穿搭与场景，不要分析人物身份，不要输出五官特征、年龄、职业、情绪判断。",
    "3) prompt_* 每个字段必须是一句完整中文 prompt（可加入少量英文锚点词，如 silhouette/fit/texture/material/pattern），便于检索或用于生成模型。",
    "   不要在 prompt_* 中包含字段名或前缀（例如不要写“上装：”“下装：”这类）。",
    "4) prompt_top 是旧字段，保留为上半身穿搭总述；如果图中可见外套和内搭，应概括两者，不要替代 prompt_top1/prompt_top2 的拆分细节。",
    "5) prompt_top1 只描述外套类：穿在最外层、承担轮廓和覆盖作用的上半身单品。常见包括风衣、大衣、西装、夹克、皮衣、羽绒服、开衫等；没有外套或无法判断时输出空字符串。",
    "6) prompt_top2 只描述内搭类：穿在外套里面或单独作为贴身/主上装的单品。常见包括衬衫、T恤、吊带、背心、针织衫、毛衣、打底衫等；没有内搭或无法判断时输出空字符串。",
    "7) 若只有一件 T 恤/衬衫/针织衫/毛衣等上装且没有外套，prompt_top1 必须为空字符串，prompt_top2 描述该单品；若外套闭合看不到内搭，不要脑补内搭，prompt_top2 为空字符串。",
    "8) prompt_top,prompt_top1,prompt_top2 与 prompt_bottom 必须包含可执行细节：长度落点（腰线/臀线/膝下/脚踝等）、廓形结构（修身/直筒/阔腿/A字等）、领型或腰线、材质与纹理。",
    "9) prompt_shoes 与 prompt_accessories 必须包含可执行细节：款式、材质、尺寸感、佩戴/搭配位置与主次关系。",
    "10) prompt_scene 必须包含地点氛围、光线方向与质感、色调、镜头感，并强调人物与环境协调留白（避免人物占比过大）。",
    "11) style_summary 必须是 8-10 个中文字符的“服饰描述总结”，采用“色调+核心单品+版型/材质”的紧凑写法，禁止空泛词（如高级感/氛围感/时尚感）。",
    "12) 避免无依据脑补；若信息不确定，优先在 notes 说明不确定点，不要编造品牌或具体型号。",
    "13) 禁止输出与图中不一致的毛衣螺纹细节（衣领/袖口/裤脚）或厚重堆叠导致的臃肿描述。",
    "14) prompt_* 若无法判断，输出空字符串。",
    `15) character_style 是数组，只能从以下标签中选择（可多选）：${styleList}`,
    `16) suitable_scenes 是数组，只能从以下场景中选择（可多选）：${sceneList}`,
    `17) suitable_seasons 是数组，只能从以下季节中选择（可多选）：${seasonList}`,
    '18) notes 为简短说明（可空字符串），用于记录不确定点和关键限制项。',
    "",
    "输出示例：",
    JSON.stringify(
      {
        prompt_top: "……（完整句，不带“上装：”前缀）",
        prompt_top1: "……（外套完整句；没有外套则为空字符串）",
        prompt_top2: "……（内搭完整句；没有内搭则为空字符串）",
        prompt_bottom: "……（完整句，不带“下装：”前缀）",
        prompt_shoes: "……（完整句，不带“鞋子：”前缀）",
        prompt_accessories: "……（完整句，不带“配饰：”前缀）",
        prompt_scene: "……（完整句，不带“场景：”前缀）",
        style_summary: "米白西装直筒套装",
        character_style: ["自然型"],
        suitable_scenes: ["日常通勤、休闲职场"],
        suitable_seasons: ["春", "秋"],
        notes: "",
      },
      null,
      2,
    ),
  ].join("\n");
};

const fetchImageAsBase64 = async (url: string, timeoutMs = 30_000, maxBytes = 6 * 1024 * 1024) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1, Number(timeoutMs) || 30_000));
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) throw new Error(`图片下载失败: HTTP ${resp.status}`);

    const contentLength = Number(resp.headers.get("content-length") || 0);
    if (contentLength > maxBytes) throw new Error(`图片过大: ${contentLength} bytes`);

    const buffer = Buffer.from(await resp.arrayBuffer());
    if (buffer.length > maxBytes) throw new Error(`图片过大: ${buffer.length} bytes`);

    const mimeType = clean(resp.headers.get("content-type")) || "image/jpeg";
    const base64 = buffer.toString("base64");
    return { dataUrl: `data:${mimeType};base64,${base64}`, mimeType, bytes: buffer.length };
  } finally {
    clearTimeout(timer);
  }
};

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const feedId = clean(body?.feedId || body?.id);
    const force = Boolean(body?.force);
    const batch = body?.batchCategory !== undefined;
    if (batch && (!isUuid(body.batchCategory) || !isUuid(feedId))) {
      return NextResponse.json({ error: "批量分析参数无效" }, { status: 400 });
    }

    if (!feedId) {
      return NextResponse.json({ error: "缺少 feedId" }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const { data: feed, error: feedErr } = await supabase
      .from("feeds")
      .select(
        "id,category_id,img_url,style_summary,character_style,suitable_scenes,suitable_seasons,prompt_top,prompt_top1,prompt_top2,prompt_bottom,prompt_shoes,prompt_accessories,prompt_scene",
      )
      .eq("id", feedId)
      .single();
    if (feedErr) throw feedErr;
    if (!feed?.img_url) {
      return NextResponse.json({ error: "该 feed 缺少 img_url" }, { status: 400 });
    }

    if (batch && body.batchCategory !== feed.category_id) {
      return NextResponse.json({ error: "图片已移动" }, { status: 409 });
    }
    const { dataUrl } = await fetchImageAsBase64(feed.img_url);

    const prompt = buildAnalyzePrompt();
    const requestedModel = clean(body?.model) || "gemini-3-flash-preview";
    // Reserve immediately before the potentially billable call. If its outcome
    // is unknown, retries must not silently repeat it.
    if (batch) {
      const { data: claimed, error } = await supabase.rpc('claim_feed_analysis', {
        p_category: body.batchCategory, p_id: feedId,
      });
      if (error) return NextResponse.json({ error: '无法确认分析状态' }, { status: 500 });
      if (!claimed) return NextResponse.json({ error: '已分析、处理中或需核对上次结果' }, { status: 409 });
    }
    const { provider, parsed, modelUsed } = await analyzeImageToStrictJson({
      imageDataUrlOrBase64: dataUrl,
      prompt,
      model: requestedModel,
    });

    if (!isJsonObject(parsed)) throw new Error("分析结果格式错误");
    const promptTop = stripLeadingLabel(parsed.prompt_top, ["上装"]);
    const promptTop1 = stripLeadingLabel(parsed.prompt_top1, ["外套", "上装外套", "上装1", "上装一"]);
    const promptTop2 = stripLeadingLabel(parsed.prompt_top2, ["内搭", "上装内搭", "上装2", "上装二"]);
    const promptBottom = stripLeadingLabel(parsed.prompt_bottom, ["下装"]);
    const promptShoes = stripLeadingLabel(parsed.prompt_shoes, ["鞋子", "鞋"]);
    const promptAccessories = stripLeadingLabel(parsed.prompt_accessories, ["配饰", "饰品"]);
    const promptScene = stripLeadingLabel(parsed.prompt_scene, ["场景"]);
    const styleSummary = stripLeadingLabel(parsed.style_summary, ["服饰总结", "风格总结", "总结", "style_summary"]);
    const scenes = filterAllowed(normalizeSceneLabels(parsed.suitable_scenes), SCENE_LABELS);
    const seasons = filterAllowed(normalizeSeasonLabels(parsed.suitable_seasons), SEASONS);
    const styles = filterAllowed(normalizeStyleLabels(parsed.character_style), STYLE_LABELS);

    const updates: Record<string, string | number | string[]> = {
      ai_analyzed_at: new Date().toISOString(),
      ai_provider: provider,
      ai_model: modelUsed,
      ai_prompt_version: AI_PROMPT_VERSION,
    };

    // Default: fill only empty fields unless force=true.
    const shouldSet = (existing: unknown, incoming: string) => (force ? Boolean(incoming) : !clean(existing) && Boolean(incoming));
    if (shouldSet(feed.prompt_top, promptTop)) updates.prompt_top = promptTop;
    if (shouldSet(feed.prompt_top1, promptTop1)) updates.prompt_top1 = promptTop1;
    if (shouldSet(feed.prompt_top2, promptTop2)) updates.prompt_top2 = promptTop2;
    if (shouldSet(feed.prompt_bottom, promptBottom)) updates.prompt_bottom = promptBottom;
    if (shouldSet(feed.prompt_shoes, promptShoes)) updates.prompt_shoes = promptShoes;
    if (shouldSet(feed.prompt_accessories, promptAccessories)) updates.prompt_accessories = promptAccessories;
    if (shouldSet(feed.prompt_scene, promptScene)) updates.prompt_scene = promptScene;
    if (shouldSet(feed.style_summary, styleSummary)) updates.style_summary = styleSummary;

    if (force ? scenes.length > 0 : !Array.isArray(feed.suitable_scenes) || feed.suitable_scenes.length === 0) {
      if (scenes.length > 0) updates.suitable_scenes = scenes;
    }

    if (force ? seasons.length > 0 : !Array.isArray(feed.suitable_seasons) || feed.suitable_seasons.length === 0) {
      if (seasons.length > 0) updates.suitable_seasons = seasons;
    }

    // character_style is stored as JSON string in this project; only set when empty unless force.
    const existingStyleStr = clean(feed.character_style);
    if (force ? styles.length > 0 : !existingStyleStr) {
      if (styles.length > 0) updates.character_style = JSON.stringify(styles);
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "无可写入字段" }, { status: 400 });
    }

    const { data: updated, error: updateErr } = await supabase
      .from("feeds")
      .update(updates)
      .eq("id", feedId)
      .select("*, feeds_category(feed_name)")
      .single();
    if (updateErr) throw updateErr;
    if (batch) {
      const { error } = await supabase.from('feed_analysis_claims').delete().eq('feed_id',feedId);
      if (error) console.error('[feeds] 批量分析标记清理失败', error.code);
    }

    return NextResponse.json({ data: updated });
  } catch (error) {
    const message = errorMessage(error, "分析失败");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
