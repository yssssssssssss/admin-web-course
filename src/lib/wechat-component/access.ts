import { NextResponse } from 'next/server';
import { canAccessWechatAuthorizations } from '@/lib/feature-access';
import { getSessionUser } from '@/lib/server-session';

export async function assertWechatAuthorizationsAccess() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }
  if (!canAccessWechatAuthorizations(user)) {
    return NextResponse.json({ error: '无权访问小程序授权模块' }, { status: 403 });
  }
  return null;
}
