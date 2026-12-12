'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { DashboardIdentity } from '@/lib/session';

const Session = createContext<{ userId: string; revision: number } | null>(null);

export function useDashboardSession() {
  const value = useContext(Session);
  if (!value) throw new Error('Missing dashboard session');
  return value;
}

export function DashboardSession({ identity, children }: { identity: DashboardIdentity; children: ReactNode }) {
  const { userId, wechatAppId, miniAppId } = identity;
  const [revision, setRevision] = useState(0);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const value = useMemo(() => ({ userId, revision }), [userId, revision]);

  useEffect(() => {
    let pending: AbortController | undefined;
    let frame = 0;

    async function verify() {
      frame = 0;
      if (pending || document.hidden) return;
      const controller = new AbortController();
      pending = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch('/api/auth/me?scope=1', { signal: controller.signal, cache: 'no-store' });
        if (controller !== pending) return;
        if (response.status === 401) return location.replace('/login');
        if (!response.ok) throw new Error();
        const scope: DashboardIdentity = await response.json();
        if (controller !== pending) return;
        if (scope.userId !== userId || scope.wechatAppId !== wechatAppId || scope.miniAppId !== miniAppId) {
          location.reload();
          return;
        }
        setRevision(n => n + 1);
        setChecking(false);
        setFailed(false);
      } catch {
        if (pending === controller) setFailed(true);
      } finally {
        clearTimeout(timeout);
        if (pending === controller) pending = undefined;
      }
    }

    function revalidate() {
      if (document.hidden) {
        setChecking(true);
        pending?.abort();
        pending = undefined;
        cancelAnimationFrame(frame);
        frame = 0;
      } else if (!pending && !frame) {
        setChecking(true);
        frame = requestAnimationFrame(verify);
      }
    }
    const restore = (event: PageTransitionEvent) => { if (event.persisted) revalidate(); };
    window.addEventListener('focus', revalidate);
    window.addEventListener('pageshow', restore);
    document.addEventListener('visibilitychange', revalidate);
    return () => {
      pending?.abort();
      pending = undefined;
      cancelAnimationFrame(frame);
      window.removeEventListener('focus', revalidate);
      window.removeEventListener('pageshow', restore);
      document.removeEventListener('visibilitychange', revalidate);
    };
  }, [userId, wechatAppId, miniAppId]);

  return (
    <Session.Provider value={value}>
      {failed && <p role="alert">登录状态核验失败，请检查网络后 <button onClick={() => location.reload()}>重新加载</button></p>}
      <div hidden={checking || failed}>{children}</div>
    </Session.Provider>
  );
}
