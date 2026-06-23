import { NextRequest, NextResponse } from 'next/server';
import { submitAudit } from '@/lib/wechat-component/api';
import { assertWechatAuthorizationsAccess } from '@/lib/wechat-component/access';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const accessDenied = await assertWechatAuthorizationsAccess();
  if (accessDenied) return accessDenied;

  try {
    const body = await request.json();
    const result = await submitAudit({
      authorizerAppId: String(body.authorizerAppId || ''),
      itemList: body.item_list,
      previewInfo: body.preview_info,
      versionDesc: typeof body.version_desc === 'string' ? body.version_desc : undefined,
      feedbackInfo: typeof body.feedback_info === 'string' ? body.feedback_info : undefined,
      feedbackStuff: typeof body.feedback_stuff === 'string' ? body.feedback_stuff : undefined,
      ugcDeclare: body.ugc_declare,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : '提交审核失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
