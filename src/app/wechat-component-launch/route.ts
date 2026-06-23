import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function GET(request: NextRequest) {
  const target = request.nextUrl.searchParams.get('target') || '';

  if (!target) {
    return new NextResponse('缺少授权目标地址', { status: 400 });
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(target);
  } catch {
    return new NextResponse('授权目标地址无效', { status: 400 });
  }

  if (targetUrl.origin !== 'https://mp.weixin.qq.com') {
    return new NextResponse('授权目标地址不允许', { status: 400 });
  }

  const escapedTarget = escapeHtml(targetUrl.toString());
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="referrer" content="origin" />
  <title>正在进入微信授权</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0f172a; color: #f8fafc; }
    main { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
    section { max-width: 420px; width: 100%; border: 1px solid rgba(255,255,255,.12); border-radius: 16px; padding: 28px; background: rgba(255,255,255,.06); text-align: center; }
    h1 { margin: 0 0 12px; font-size: 22px; }
    p { margin: 8px 0; color: #cbd5e1; line-height: 1.7; }
    a { color: #bfdbfe; }
  </style>
</head>
<body>
  <main>
    <section>
      <h1>正在进入微信授权</h1>
      <p>如果页面没有自动跳转，请点击下方链接继续。</p>
      <p><a id="auth-link" href="${escapedTarget}" rel="noreferrer">继续授权</a></p>
    </section>
  </main>
  <script>
    setTimeout(function () {
      window.location.href = ${JSON.stringify(targetUrl.toString())};
    }, 300);
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Referrer-Policy': 'origin',
      'Cache-Control': 'no-store',
    },
  });
}
