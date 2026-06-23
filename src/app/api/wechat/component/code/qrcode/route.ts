import { NextRequest, NextResponse } from 'next/server';
import { getTrialQrcode } from '@/lib/wechat-component/api';
import { assertWechatAuthorizationsAccess } from '@/lib/wechat-component/access';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const accessDenied = await assertWechatAuthorizationsAccess();
  if (accessDenied) return accessDenied;

  try {
    const authorizerAppId = request.nextUrl.searchParams.get('authorizerAppId') || '';
    const path = request.nextUrl.searchParams.get('path') || '';
    const result = await getTrialQrcode(authorizerAppId, path);

    return new NextResponse(result.buffer, {
      headers: {
        'Content-Type': result.contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '获取体验二维码失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
