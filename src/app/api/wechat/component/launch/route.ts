import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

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

  return NextResponse.redirect(targetUrl);
}
