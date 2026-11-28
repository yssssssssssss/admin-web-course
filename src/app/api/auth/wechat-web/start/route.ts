import { NextRequest, NextResponse } from 'next/server';
import {
  WECHAT_WEB_STATE_COOKIE,
  assertWechatWebConfig,
  buildWechatWebAuthorizeUrl,
  createWechatWebState,
  getRequestBaseUrl,
} from '@/lib/wechat-web';

export async function GET(request: NextRequest) {
  const baseUrl = getRequestBaseUrl(request);

  try {
    const config = assertWechatWebConfig(baseUrl);
    const state = createWechatWebState();
    const response = NextResponse.redirect(buildWechatWebAuthorizeUrl(config, state));

    response.cookies.set(WECHAT_WEB_STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60,
    });

    return response;
  } catch (error) {
    console.error('[wechat-web] start failed:', error);
    const loginUrl = new URL('/login', baseUrl || request.nextUrl.origin);
    loginUrl.searchParams.set('error', 'wechat_web_config');
    return NextResponse.redirect(loginUrl);
  }
}
