import { getSupabaseServiceClient } from "@/lib/supabase";
import type { HomeConfig } from "@/types/home";

const primaryTable = "home_configs";
const fallbackTable = "home_config";

type HomeConfigRow = {
  id: string;
  data?: HomeConfig;
  config?: HomeConfig;
  version_id: string | null;
  created_at: string;
  updated_at: string;
  user_id?: string;
};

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

export const fetchHomeConfig = async (userId?: string): Promise<{ config: HomeConfig | null; id?: string }> => {
  const supabase = getSupabaseServiceClient();
  const fetchFromTable = async (table: string) => {
    let query = supabase.from(table).select("*").order("updated_at", { ascending: false }).limit(1);
    if (userId) {
      query = query.eq("user_id", userId);
    }
    return query.maybeSingle();
  };

  const parseRow = (row: HomeConfigRow) => {
    const rawData: HomeConfig | undefined = row.data;
    const rawConfig: HomeConfig | undefined = row.config as HomeConfig | undefined;
    const raw = (rawData ?? rawConfig ?? {}) as HomeConfig;
    const parsed = ensureDefaults({
      ...raw,
      versionId: row.version_id ?? undefined,
      created_at: row.created_at,
      updated_at: row.updated_at,
    });
    return { config: parsed, id: row.id };
  };

  // 优先使用版本指针 current_version
  try {
    const { data: cfg } = await supabase
      .from('home_configs')
      .select('id, user_id, current_version')
      .eq('user_id', userId || '')
      .limit(1)
      .maybeSingle();
    if (cfg?.current_version) {
      const { data: ver } = await supabase
        .from('home_config_versions')
        .select('*')
        .eq('id', cfg.current_version)
        .maybeSingle();
      if (ver) {
        const hero: HomeConfig['hero'] = (ver.hero as HomeConfig['hero']) || {
          backgroundImage: '', titles: [], description: '', chips: [], chipText: '', buttonText: '', buttonLink: ''
        };
        const photoSlides: HomeConfig['photoWall']['slides'] = ((ver.photo_wall as { slides: HomeConfig['photoWall']['slides'] })?.slides) || [];
        const brandItems: HomeConfig['brands']['items'] = ((ver.brands as { items: HomeConfig['brands']['items'] })?.items) || [];
        const curatorButtons: HomeConfig['curators']['buttons'] = ((ver.curators as { buttons: HomeConfig['curators']['buttons'] })?.buttons) || [];
        const studentItems: HomeConfig['students']['items'] = ((ver.students as { items: HomeConfig['students']['items'] })?.items) || [];
        const breakItems: NonNullable<HomeConfig['breakCycle']>['items'] = ((ver.break_cycle as { items: NonNullable<HomeConfig['breakCycle']>['items'] })?.items) || [];
        const designedItems: NonNullable<HomeConfig['designedFor']>['items'] = ((ver.designed_for as { items: NonNullable<HomeConfig['designedFor']>['items'] })?.items) || [];
        const parsed = ensureDefaults({
          hero,
          photoWall: { slides: photoSlides },
          brands: { items: brandItems },
          curators: { buttons: curatorButtons },
          students: { items: studentItems },
          breakCycle: { items: breakItems },
          designedFor: { items: designedItems },
          versionId: cfg.current_version,
        });
        return { config: parsed, id: cfg.id };
      }
    } else if (cfg?.id) {
      const { data: ver } = await supabase
        .from('home_config_versions')
        .select('*')
        .eq('config_id', cfg.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (ver) {
        const hero: HomeConfig['hero'] = (ver.hero as HomeConfig['hero']) || {
          backgroundImage: '', titles: [], description: '', chips: [], chipText: '', buttonText: '', buttonLink: ''
        };
        const photoSlides: HomeConfig['photoWall']['slides'] = ((ver.photo_wall as { slides: HomeConfig['photoWall']['slides'] })?.slides) || [];
        const brandItems: HomeConfig['brands']['items'] = ((ver.brands as { items: HomeConfig['brands']['items'] })?.items) || [];
        const curatorButtons: HomeConfig['curators']['buttons'] = ((ver.curators as { buttons: HomeConfig['curators']['buttons'] })?.buttons) || [];
        const studentItems: HomeConfig['students']['items'] = ((ver.students as { items: HomeConfig['students']['items'] })?.items) || [];
        const breakItems: NonNullable<HomeConfig['breakCycle']>['items'] = ((ver.break_cycle as { items: NonNullable<HomeConfig['breakCycle']>['items'] })?.items) || [];
        const designedItems: NonNullable<HomeConfig['designedFor']>['items'] = ((ver.designed_for as { items: NonNullable<HomeConfig['designedFor']>['items'] })?.items) || [];
        const parsed = ensureDefaults({
          hero,
          photoWall: { slides: photoSlides },
          brands: { items: brandItems },
          curators: { buttons: curatorButtons },
          students: { items: studentItems },
          breakCycle: { items: breakItems },
          designedFor: { items: designedItems },
          versionId: ver.id,
        });
        return { config: parsed, id: cfg.id };
      }
    }
  } catch {
    // ignore and fallback
  }

  const primary = await fetchFromTable(primaryTable);

  const tableMissing =
    primary.error &&
    (primary.error.message || "").match(/(relation|table).*(does not exist|not exist|Could not find)/i);
  const noData = !primary.error && !primary.data;

  if (primary.error && !tableMissing) {
    throw new Error(`拉取首页配置失败: ${primary.error.message}`);
  }

  if (primary.data) {
    return parseRow(primary.data);
  }

  if (tableMissing || noData) {
    const fallback = await fetchFromTable(fallbackTable);
    const fallbackMissing =
      fallback.error &&
      (fallback.error.message || "").match(/(relation|table).*(does not exist|not exist|Could not find)/i);
    if (fallback.error && !fallbackMissing) {
      throw new Error(`拉取首页配置失败: ${fallback.error.message}`);
    }
    if (fallback.data) {
      return parseRow(fallback.data);
    }
  }

  return { config: null };
};

export const saveHomeConfig = async (payload: HomeConfig, userId: string) => {
  const supabase = getSupabaseServiceClient();
  const normalized = ensureDefaults(payload);

  // 获取或创建配置主表行（仅维护指针，不存快照）
  const { data: cfgRow, error: cfgErr } = await supabase
    .from('home_configs')
    .select('id, user_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  let configId = cfgRow?.id;
  if (!configId && !cfgErr) {
    const { data: created, error: createCfgErr } = await supabase
      .from('home_configs')
      .insert({ user_id: userId, name: 'default' })
      .select('id')
      .maybeSingle();
    if (createCfgErr) throw new Error(`创建配置主表失败: ${createCfgErr.message}`);
    configId = created?.id;
  }

  // 构造版本表数据（模块化 JSON，蛇形命名）
  const versionRow: Partial<HomeConfigVersionRow> = {
    config_id: configId,
    user_id: userId,
    remark: null,
    hero: normalized.hero,
    photo_wall: normalized.photoWall,
    brands: normalized.brands,
    curators: normalized.curators,
    students: normalized.students,
    break_cycle: normalized.breakCycle,
    designed_for: normalized.designedFor,
    published: true,
  };

  const { data: ver, error: verErr } = await supabase
    .from('home_config_versions')
    .insert(versionRow)
    .select('id, created_at')
    .maybeSingle();
  if (verErr) throw new Error(`创建版本失败: ${verErr.message}`);

  // 更新当前版本指针
  if (configId && ver?.id) {
    const { error: ptrErr } = await supabase
      .from('home_configs')
      .update({ current_version: ver.id })
      .eq('id', configId);
    if (ptrErr) throw new Error(`更新当前版本失败: ${ptrErr.message}`);
  }

  // 保留最近3个版本
  if (configId) {
    const { data: allVers } = await supabase
      .from('home_config_versions')
      .select('id, created_at')
      .eq('config_id', configId)
      .order('created_at', { ascending: false });
    const toDelete = (allVers || []).slice(3);
    if (toDelete.length) {
      const ids = (toDelete as Array<{ id: string }>).map((v) => v.id);
      await supabase.from('home_config_versions').delete().in('id', ids);
    }
  }

  return { id: configId, versionId: ver?.id, updatedAt: ver?.created_at };
};

// 版本管理
type HomeConfigVersionRow = {
  id: string;
  config_id?: string;
  user_id: string;
  created_at: string;
  remark?: string | null;
  hero?: unknown;
  photo_wall?: unknown;
  brands?: unknown;
  curators?: unknown;
  students?: unknown;
  break_cycle?: unknown;
  designed_for?: unknown;
  published?: boolean;
  // legacy
  data?: HomeConfig;
  config?: HomeConfig;
};

export const listConfigVersions = async (userId: string) => {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from("home_config_versions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`拉取版本失败: ${error.message}`);

  const mapRowToHome = (row: HomeConfigVersionRow): HomeConfig => {
    const hero: HomeConfig["hero"] = (row.hero as HomeConfig["hero"]) || {
      backgroundImage: "",
      titles: [],
      description: "",
      chips: [],
      chipText: "",
      buttonText: "",
      buttonLink: "",
    };
    const photoSlides: HomeConfig["photoWall"]["slides"] = ((row.photo_wall as { slides: HomeConfig["photoWall"]["slides"] })?.slides) || [];
    const brandItems: HomeConfig["brands"]["items"] = ((row.brands as { items: HomeConfig["brands"]["items"] })?.items) || [];
    const curatorButtons: HomeConfig["curators"]["buttons"] = ((row.curators as { buttons: HomeConfig["curators"]["buttons"] })?.buttons) || [];
    const studentItems: HomeConfig["students"]["items"] = ((row.students as { items: HomeConfig["students"]["items"] })?.items) || [];
    const breakItems: NonNullable<HomeConfig["breakCycle"]>["items"] = ((row.break_cycle as { items: NonNullable<HomeConfig["breakCycle"]>["items"] })?.items) || [];
    const designedItems: NonNullable<HomeConfig["designedFor"]>["items"] = ((row.designed_for as { items: NonNullable<HomeConfig["designedFor"]>["items"] })?.items) || [];
    return ensureDefaults({
      hero,
      photoWall: { slides: photoSlides },
      brands: { items: brandItems },
      curators: { buttons: curatorButtons },
      students: { items: studentItems },
      breakCycle: { items: breakItems },
      designedFor: { items: designedItems },
    });
  };

  return (data || []).map((row) => ({
    id: row.id,
    note: (row.remark as string) || "",
    created_at: row.created_at,
    payload: (row.hero || row.data || row.config) ? mapRowToHome(row) : ensureDefaults({} as HomeConfig),
  }));
};

export const applyVersionToConfig = async (versionId: string, userId: string) => {
  const supabase = getSupabaseServiceClient();
  console.log('[HOME CONFIG] applyVersionToConfig called', { versionId, userId });
  const { data: row, error } = await supabase
    .from("home_config_versions")
    .select("*")
    .eq("id", versionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error('[HOME CONFIG] applyVersionToConfig query error', { versionId, userId, message: error.message });
    throw new Error(`读取版本失败: ${error.message}`);
  }
  if (!row) {
    console.warn('[HOME CONFIG] applyVersionToConfig no row found', { versionId, userId });
    throw new Error("版本不存在");
  }
  const hasDataCol = !!row.data;
  const hasConfigCol = !!row.config;
  const hasStructured = !!(row.hero || row.photo_wall || row.brands || row.curators || row.break_cycle || row.designed_for);
  console.log('[HOME CONFIG] applyVersionToConfig row fetched', { versionId, userId, hasDataCol, hasConfigCol, hasStructured });

  const structured: HomeConfig | undefined = hasStructured
    ? {
      hero: (row.hero as HomeConfig['hero']) || { backgroundImage: '', titles: [], description: '', chips: [], chipText: '', buttonText: '', buttonLink: '' },
      photoWall: (row.photo_wall as { slides: HomeConfig['photoWall']['slides'] }) || { slides: [] },
      brands: (row.brands as { items: HomeConfig['brands']['items'] }) || { items: [] },
      curators: (row.curators as { buttons: HomeConfig['curators']['buttons'] }) || { buttons: [] },
      students: (row.students as { items: HomeConfig['students']['items'] }) || { items: [] },
      breakCycle: (row.break_cycle as { items: NonNullable<HomeConfig['breakCycle']>['items'] }) || { items: [] },
      designedFor: (row.designed_for as { items: NonNullable<HomeConfig['designedFor']>['items'] }) || { items: [] },
    }
    : undefined;
  const legacy = (row.data ?? row.config) as HomeConfig | undefined;
  const payload = ensureDefaults(structured || legacy || ({} as HomeConfig));

  // 更新指针到 current_version（若列存在）；若不存在，回退到保存整份配置
  const { data: cfgRow } = await supabase
    .from('home_configs')
    .select('id, current_version, user_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();

  if (cfgRow?.id) {
    const { error: patchErr } = await supabase
      .from('home_configs')
      .update({ current_version: versionId })
      .eq('id', cfgRow.id);
    if (!patchErr) {
      return { id: cfgRow.id, versionId: versionId, updatedAt: new Date().toISOString() };
    }
    console.warn('[HOME CONFIG] current_version update failed, fallback to save payload', patchErr?.message);
  }

  try {
    const result = await saveHomeConfig({ ...payload, versionId }, userId);
    console.log('[HOME CONFIG] applyVersionToConfig saved', { versionId, userId, result });
    return result;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[HOME CONFIG] applyVersionToConfig save error', { versionId, userId, message: msg });
    throw e;
  }
};

export const deleteVersion = async (versionId: string, userId: string) => {
  const supabase = getSupabaseServiceClient();
  const { error } = await supabase
    .from("home_config_versions")
    .delete()
    .eq("id", versionId)
    .eq("user_id", userId);
  if (error) throw new Error(`删除版本失败: ${error.message}`);
  return { success: true };
};

export const createConfigVersion = async (userId: string, payload: HomeConfig, note?: string) => {
  const supabase = getSupabaseServiceClient();
  const normalized = ensureDefaults(payload);
  // 获取或创建配置主表行
  const { data: cfg, error: cfgErr } = await supabase
    .from('home_configs')
    .select('id, user_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  let configId = cfg?.id;
  if (!configId && !cfgErr) {
    const { data: created, error: createCfgErr } = await supabase
      .from('home_configs')
      .insert({ user_id: userId, name: 'default' })
      .select('id')
      .maybeSingle();
    if (createCfgErr) console.warn('[HOME CONFIG] create home_configs failed', createCfgErr.message);
    configId = created?.id;
  }

  // 构造版本表数据（蛇形命名）
  const versionRow: Partial<HomeConfigVersionRow> = {
    config_id: configId,
    user_id: userId,
    remark: note || null,
    hero: normalized.hero,
    photo_wall: normalized.photoWall,
    brands: normalized.brands,
    curators: normalized.curators,
    students: normalized.students,
    break_cycle: normalized.breakCycle,
    designed_for: normalized.designedFor,
    published: true,
  };

  // 插入版本行；若列不存在则回退到旧 data/config 列结构
  const first = await supabase
    .from('home_config_versions')
    .insert(versionRow)
    .select('id, created_at')
    .maybeSingle();
  let data = first.data;
  let error = first.error;
  if (error) {
    const legacyRow: Partial<HomeConfigVersionRow> = { user_id: userId, remark: note || null, data: normalized };
    const r = await supabase
      .from('home_config_versions')
      .insert(legacyRow)
      .select('id, created_at')
      .maybeSingle();
    data = r.data;
    error = r.error;
  }
  if (error) throw new Error(`创建版本失败: ${error?.message || String(error)}`);

  // 更新当前版本指针（若存在列）
  if (configId) {
    const { error: ptrErr } = await supabase
      .from('home_configs')
      .update({ current_version: data?.id })
      .eq('id', configId);
    if (ptrErr) console.warn('[HOME CONFIG] update current_version failed', ptrErr.message);
  }

  // 保留最近3个版本
  if (configId) {
    const { data: allVers } = await supabase
      .from('home_config_versions')
      .select('id, created_at')
      .eq('config_id', configId)
      .order('created_at', { ascending: false });
    const toDelete = (allVers || []).slice(3);
    if (toDelete.length) {
      const ids = (toDelete as Array<{ id: string }>).map((v) => v.id);
      await supabase.from('home_config_versions').delete().in('id', ids);
    }
  }

  return { id: data?.id, created_at: data?.created_at };
};
