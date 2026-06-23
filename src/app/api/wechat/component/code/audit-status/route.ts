import { NextRequest, NextResponse } from 'next/server';
import { getLatestAuditStatus } from '@/lib/wechat-component/api';
import { assertWechatAuthorizationsAccess } from '@/lib/wechat-component/access';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const accessDenied = await assertWechatAuthorizationsAccess();
  if (accessDenied) return accessDenied;

  try {
    const body = await request.json();
    const result = await getLatestAuditStatus(String(body.authorizerAppId || ''));
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : '查询审核状态失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
