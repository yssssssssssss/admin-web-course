import { NextRequest, NextResponse } from 'next/server';
import { exchangeAuthorizationCode } from '@/lib/wechat-component/api';
import { saveAuthorizationExchangeStatus } from '@/lib/wechat-component/store';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const authCode = request.nextUrl.searchParams.get('auth_code') || '';

  if (!authCode) {
    return new NextResponse('缺少 auth_code', { status: 400 });
  }

  try {
    const { authorizerAppId, hasRefreshToken } = await exchangeAuthorizationCode(authCode);
    await saveAuthorizationExchangeStatus({
      authorizerAppId,
      infoType: 'callback',
      hasAuthorizationCode: true,
      hasRefreshToken,
    });
    const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>授权成功</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0f172a; color: #f8fafc; }
    main { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
    section { max-width: 520px; width: 100%; border: 1px solid rgba(255,255,255,.12); border-radius: 16px; padding: 28px; background: rgba(255,255,255,.06); }
    h1 { margin: 0 0 12px; font-size: 24px; }
    p { margin: 8px 0; color: #cbd5e1; }
    code { color: #93c5fd; }
    a { color: #bfdbfe; }
  </style>
</head>
<body>
  <main>
    <section>
      <h1>小程序授权成功</h1>
      <p>已授权小程序 AppID：<code>${authorizerAppId}</code></p>
      <p>你可以关闭此页面，回到后台查看授权状态。</p>
      <p><a href="/wechat-authorizations">返回授权管理</a></p>
    </section>
  </main>
</body>
</html>`;
    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '授权回调处理失败';
    await saveAuthorizationExchangeStatus({
      infoType: 'callback',
      hasAuthorizationCode: true,
      error: message,
    });
    return new NextResponse(message, { status: 500 });
  }
}
