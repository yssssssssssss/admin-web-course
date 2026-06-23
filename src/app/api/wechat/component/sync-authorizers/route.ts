import { NextResponse } from 'next/server';
import { syncAuthorizerList } from '@/lib/wechat-component/api';
import { assertWechatAuthorizationsAccess } from '@/lib/wechat-component/access';

export const runtime = 'nodejs';

export async function POST() {
  const accessDenied = await assertWechatAuthorizationsAccess();
  if (accessDenied) return accessDenied;

  try {
    const result = await syncAuthorizerList();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : '同步授权列表失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
