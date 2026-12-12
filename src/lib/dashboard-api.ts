import { NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';

export const privateJson = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export function pageArgs(request: Request, size = 20) {
  const query = new URL(request.url).searchParams;
  const page = Number(query.get('page') ?? 1);
  const pageSize = Number(query.get('pageSize') ?? size);
  if (!Number.isInteger(page) || page < 1 || page > 2147483647 ||
      !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) return null;
  return { p_page: page, p_size: pageSize };
}

// Arguments are constructed by the route. Never forward session fields from a request body.
export async function dashboardRpc(name: string, args: Record<string, unknown>, signal?: AbortSignal) {
  const rpc = getSupabaseServiceClient().rpc(name, args);
  if (signal) rpc.abortSignal(signal);
  const { data, error } = await rpc;
  if (!error) return privateJson(data);
  if (error.code === 'P0403') return privateJson({ error: '无权操作所选记录' }, 403);
  if (error.code === 'P0404') return privateJson({ error: '记录不存在或无权访问' }, 404);
  if (error.code === 'P0409') return privateJson({ error: '数据已变化，请刷新后重试' }, 409);
  if (error.code?.startsWith('22')) return privateJson({ error: '请求参数无效' }, 400);
  if (!signal?.aborted) console.error('[dashboard]', name, error.code);
  return privateJson({ error: '数据操作失败，请稍后重试' }, 500);
}
