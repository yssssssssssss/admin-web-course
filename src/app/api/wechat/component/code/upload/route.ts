import { NextRequest, NextResponse } from 'next/server';
import { uploadTrialVersion } from '@/lib/wechat-component/api';
import { assertWechatAuthorizationsAccess } from '@/lib/wechat-component/access';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const accessDenied = await assertWechatAuthorizationsAccess();
  if (accessDenied) return accessDenied;

  try {
    const body = await request.json();
    const result = await uploadTrialVersion({
      authorizerAppId: String(body.authorizerAppId || ''),
      templateId: Number(body.templateId),
      userVersion: String(body.userVersion || ''),
      userDesc: String(body.userDesc || ''),
      extJson: String(body.extJson || '{}'),
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : '上传体验版失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
