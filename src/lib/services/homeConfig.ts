import { isUuid } from "@/lib/course-access";
import { dashboardRpc, privateJson } from "@/lib/dashboard-api";
import { getSessionUser } from "@/lib/server-session";
import type { HomeConfig } from "@/types/home";

const ensureDefaults = (config: HomeConfig): HomeConfig => {
  const normalized: HomeConfig = {
    hero: {
      backgroundImage: config.hero?.backgroundImage || "",
      titles: Array.isArray(config.hero?.titles) ? config.hero.titles : [],
      description: config.hero?.description || "",
      chips: Array.isArray(config.hero?.chips) ? config.hero.chips : [],
      chipText: config.hero?.chipText || "",
      buttonText: config.hero?.buttonText || "",
      buttonLink: config.hero?.buttonLink || "",
    },
    brands: { items: Array.isArray(config.brands?.items) ? config.brands.items : [] },
    students: { items: Array.isArray(config.students?.items) ? config.students.items : [] },
    photoWall: { slides: Array.isArray(config.photoWall?.slides) ? config.photoWall.slides : [] },
    curators: { buttons: Array.isArray(config.curators?.buttons) ? config.curators.buttons : [] },
    breakCycle: { items: Array.isArray(config.breakCycle?.items) ? config.breakCycle.items : [] },
    designedFor: { items: Array.isArray(config.designedFor?.items) ? config.designedFor.items : [] },
    versionId: config.versionId,
    created_at: config.created_at,
    updated_at: config.updated_at,
  };
  return normalized;
};

type HomeAction = 'save' | 'create' | 'apply' | 'delete';

export async function readHome(request: Request, id?: string) {
  const session = await getSessionUser();
  if (!session) return privateJson({ error: '未登录' }, 401);
  if (id !== undefined && !isUuid(id)) return privateJson({ error: '版本编号无效' }, 400);
  return dashboardRpc('read_home_version', { p_actor: session.userId, p_id: id ?? null }, request.signal);
}

export async function writeHome(request: Request, action: HomeAction, id?: string) {
  const session = await getSessionUser();
  if (!session) return privateJson({ error: '未登录' }, 401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      (id !== undefined && !isUuid(id)) ||
      (body.expectedVersion != null && !isUuid(body.expectedVersion)) ||
      (body.note != null && typeof body.note !== 'string')) {
    return privateJson({ error: '版本参数无效' }, 400);
  }
  const saving = action === 'save' || action === 'create';
  let config = body.config;
  let check = Object.hasOwn(body, 'expectedVersion');
  let expected = body.expectedVersion ?? null;
  // An older client can create a named snapshot of the saved configuration.
  if (action === 'create' && !Object.hasOwn(body, 'config')) {
    const read = await dashboardRpc('read_home_version', { p_actor: session.userId, p_id: null });
    if (!read.ok) return read;
    config = (await read.json()).data;
    if (!check) expected = config?.versionId ?? null;
    check = true;
  }
  if (saving && (!config?.hero || typeof config.hero !== 'object' || Array.isArray(config.hero))) {
    return privateJson({ error: '缺少配置数据' }, 400);
  }
  return dashboardRpc('write_home_version', {
    p_actor: session.userId, p_action: saving ? 'save' : action, p_id: id ?? null,
    p_config: saving ? ensureDefaults(config) : null, p_note: body.note ?? null,
    p_check: check, p_expected: expected,
  });
}
