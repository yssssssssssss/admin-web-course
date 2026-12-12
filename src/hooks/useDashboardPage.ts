'use client';

import { useCallback, useEffect, useState } from 'react';

export type Pagination = { page: number; pageSize: number; total: number; totalPages: number };
export type DashboardPage<T> = { data: T[]; pagination: Pagination; version?: string };

export function useDashboardPage<T>(endpoint: string | null, pageSize = 20) {
  const [request, setRequest] = useState({ endpoint, page: 1, revision: 0 });
  const [result, setResult] = useState<{ request: typeof request; body?: DashboardPage<T>; error?: string }>();
  if (request.endpoint !== endpoint) setRequest({ endpoint, page: 1, revision: 0 });
  const current = result?.request === request && request.endpoint === endpoint ? result : undefined;
  const goTo = useCallback((page: number) => {
    setRequest(prev => ({ endpoint, page, revision: prev.revision + 1 }));
  }, [endpoint]);
  const reload = useCallback(() => {
    setRequest(prev => ({ ...prev, page: current?.body?.pagination.page ?? prev.page, revision: prev.revision + 1 }));
  }, [current?.body?.pagination.page]);

  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    const url = new URL(endpoint, window.location.origin);
    url.searchParams.set('page', String(request.page));
    url.searchParams.set('pageSize', String(pageSize));
    fetch(url, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.data) || !body.pagination) {
          throw new Error(body.error || '列表加载失败');
        }
        if (!controller.signal.aborted) setResult({ request, body });
      })
      .catch(reason => {
        if (!controller.signal.aborted) setResult({ request, error: reason instanceof Error ? reason.message : '列表加载失败' });
      });
    return () => controller.abort();
  }, [endpoint, pageSize, request]);

  const replace = (body: DashboardPage<T>) => setResult({ request, body });
  return {
    rows: current?.body?.data ?? [], pagination: current?.body?.pagination,
    version: current?.body?.version, loading: Boolean(endpoint && !current),
    error: current?.error, goTo, reload, replace,
  };
}
