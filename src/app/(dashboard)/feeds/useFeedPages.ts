import { useDashboardSession } from '@/components/dashboard/DashboardSession';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// 定义场景分类数据类型
export interface FeedsCategory {
  total: number;
  sort_issue: boolean;
  id: string;
  feed_name: string;
  sort_number: number;
  scene_status: boolean;
}

// 定义feed数据类型
export interface Feed {
  is_analyzed?: boolean;
  id: string;
  img_url: string | null;
  feed_title: string | null;
  feed_itme: string | null;
  category_id: string;
  character_style: string | null;
  status: boolean;
  sort_number: number | null;
  img_source: string | null;
  prompt_top?: string | null;
  prompt_top1?: string | null;
  prompt_top2?: string | null;
  prompt_bottom?: string | null;
  prompt_shoes?: string | null;
  prompt_accessories?: string | null;
  prompt_scene?: string | null;
  suitable_scenes?: string[] | null;
  suitable_seasons?: string[] | null;
  ai_analyzed_at?: string | null;
  feeds_category?: { feed_name: string };
}

export const parseStyleTagsFromValue = (value: string | null | undefined): string[] => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
    }
  } catch {
    // ignore parse errors and fallback to plain text style value
  }
  const text = value.trim();
  return text ? [text] : [];
};

type SortView = 'recent' | 'manual';
type Page = {
  view: SortView;
  expanded: boolean;
  loading: boolean;
  version?: string;
  error?: string;
};

type Notify = (toast: {message: string; type: 'success' | 'error'}) => void;

export function useFeedPages(notify: Notify) {
  const { revision } = useDashboardSession();
  const [categories, setCategories] = useState<FeedsCategory[]>([]);
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [selectedStyleTags, setSelectedStyleTags] = useState<Record<string, string[]>>({});
  const [loadedRevision, setLoadedRevision] = useState(-1);
  const loading = revision !== loadedRevision;
  const [isReordering, setIsReordering] = useState(false);
  const [pages, setPages] = useState<Record<string, Page>>({});
  const views = useRef(new Map<string, SortView>());
  const requests = useRef(new Map<string, AbortController>());
  const feedsByCategory = useMemo(() => {
    const result: Record<string, Feed[]> = {};
    for (const row of feeds) (result[row.category_id] ??= []).push(row);
    return result;
  }, [feeds]);

  const loadSummary = useCallback(async () => {
    requests.current.get('summary')?.abort();
    const controller = new AbortController();
    requests.current.set('summary', controller);
    try {
      const response = await fetch('/api/feeds?view=summary', { signal: controller.signal, cache: 'no-store' });
      const body = await response.json();
      if (!response.ok || !Array.isArray(body.data)) throw new Error();
      if (!controller.signal.aborted) setCategories(body.data);
    } catch {
      if (!controller.signal.aborted) {
        setCategories([]);
        notify({ type: 'error', message: '加载场景分类失败' });
      }
    } finally {
      if (!controller.signal.aborted) setLoadedRevision(revision);
    }
  }, [notify, revision]);

  const loadPage = useCallback(async (id: string, view: SortView, offset = 0, version?: string) => {
    requests.current.get(id)?.abort();
    const controller = new AbortController();
    requests.current.set(id, controller);
    views.current.set(id, view);
    setPages(prev => ({ ...prev, [id]: { view, expanded: true, loading: true, version } }));
    if (!offset) setFeeds(prev => prev.filter(f => f.category_id !== id));
    try {
      const params = new URLSearchParams({ view, categoryId: id, offset: String(offset) });
      if (version) params.set('version', version);
      const response = await fetch('/api/feeds?' + params, { signal: controller.signal, cache: 'no-store' });
      const body = await response.json();
      if (controller.signal.aborted) return;
      if (response.status === 409 && offset) {
        notify({ type: 'error', message: '分类已更新，已重新加载第一页' });
        void loadPage(id, view);
        return;
      }
      if (!response.ok || !Array.isArray(body.data)) throw new Error(body.error || '加载图片失败');
      const rows: Feed[] = body.data;
      setFeeds(prev => [...prev, ...rows]);
      setSelectedStyleTags(prev => ({
        ...prev, ...Object.fromEntries(rows.map(f => [f.id, parseStyleTagsFromValue(f.character_style)])),
      }));
      setCategories(prev => prev.map(c => c.id === id ? { ...c, total: body.total } : c));
      setPages(prev => ({ ...prev, [id]: { view, expanded: true, loading: false, version: body.version } }));
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : '加载图片失败';
      setPages(prev => ({ ...prev, [id]: { view, expanded: true, loading: false, error: message, version } }));
    }
  }, [notify]);

  const handleToggleCategory = (id: string, expanded: boolean) => {
    if (isReordering) return;
    if (!expanded) return void loadPage(id, pages[id]?.view ?? 'recent');
    views.current.delete(id);
    requests.current.get(id)?.abort();
    setPages(prev => ({ ...prev, [id]: { ...prev[id], expanded: false, loading: false } }));
    setFeeds(prev => prev.filter(f => f.category_id !== id));
  };

  const refresh = useCallback((...ids: string[]) => {
    void loadSummary();
    for (const id of new Set(ids)) {
      const view = views.current.get(id);
      if (view) void loadPage(id, view);
    }
  }, [loadSummary, loadPage]);

  useEffect(() => {
    const pending = requests.current;
    refresh(...views.current.keys());
    return () => pending.forEach(controller => controller.abort());
  }, [revision, refresh]);

  const saveMove = async (source: Feed, target: Feed, after: boolean) => {
    const id = source.category_id;
    const page = pages[id];
    if (isReordering || page?.view !== 'manual' || page.loading || !page.version || source.id === target.id) return;
    if (target.category_id !== id) {
      notify({ type: 'error', message: '只能在同一分类内拖拽排序' });
      return;
    }
    const snapshot = requests.current.get(id);
    const rows = feedsByCategory[id];
    const positions = new Map(rows.map((f, index) => [f.id, index]));
    const from = positions.get(source.id);
    const to = positions.get(target.id);
    if (from === undefined || to === undefined) return;
    const dest = to + Number(after) - Number(from < to);
    if (dest === from) return;
    const desired = rows.slice();
    desired.splice(from, 1);
    desired.splice(dest, 0, source);
    // Reorder only this loaded prefix. The database owns all unseen ranks.
    const applyOrder = (ordered: Feed[]) => setFeeds(prev => {
      const current = new Map(prev.map(row => [row.id, row]));
      return [...prev.filter(row => row.category_id !== id),
        ...ordered.flatMap((row, index) => {
          const latest = current.get(row.id);
          return latest?.category_id === id ? [{ ...latest, sort_number: index + 1 }] : [];
        })];
    });
    setIsReordering(true);
    applyOrder(desired);
    try {
      const response = await fetch('/api/feeds', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'move', categoryId: id, id: source.id, targetId: target.id, after, version: page.version }),
      });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.error || '保存排序失败');
      if (snapshot !== requests.current.get(id)) return refresh(id);
      setPages(prev => ({ ...prev, [id]: { ...prev[id], version: body.version } }));
      setCategories(prev => prev.map(c => c.id === id ? { ...c, sort_issue: false } : c));
      notify({ type: 'success', message: '已保存手动排序' });
    } catch (error) {
      if (snapshot === requests.current.get(id)) applyOrder(rows);
      notify({ type: 'error', message: error instanceof Error ? error.message : '保存排序失败' });
      refresh(id);
    } finally {
      setIsReordering(false);
    }
  };

  return { categories, setCategories, feeds, setFeeds, pages, loading, loadPage, feedsByCategory, refresh,
    selectedStyleTags, setSelectedStyleTags, saveMove, isReordering, handleToggleCategory };
}
