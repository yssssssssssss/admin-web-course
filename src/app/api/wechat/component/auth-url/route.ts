import QRCode from 'qrcode';
import { NextResponse } from 'next/server';
import { buildAuthorizationUrl, buildLaunchUrl } from '@/lib/wechat-component/api';
import { assertWechatAuthorizationsAccess } from '@/lib/wechat-component/access';

export const runtime = 'nodejs';

export async function POST() {
  const accessDenied = await assertWechatAuthorizationsAccess();
  if (accessDenied) return accessDenied;

  try {
    const { authUrl, expiresIn } = await buildAuthorizationUrl();
    const launchUrl = buildLaunchUrl(authUrl);
    const qrCodeSvg = await QRCode.toString(launchUrl, {
      type: 'svg',
      margin: 1,
      width: 240,
      color: {
        dark: '#111827',
        light: '#ffffff',
      },
    });

    return NextResponse.json({
      success: true,
      authUrl,
      launchUrl,
      qrCodeSvg,
      expiresIn,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '生成授权二维码失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
