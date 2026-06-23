import { NextResponse } from 'next/server';
import { getWechatComponentConfigStatus } from '@/lib/wechat-component/config';
import { getWechatComponentStateFile, readWechatComponentState } from '@/lib/wechat-component/store';
import { assertWechatAuthorizationsAccess } from '@/lib/wechat-component/access';

export const runtime = 'nodejs';

export async function GET() {
  const accessDenied = await assertWechatAuthorizationsAccess();
  if (accessDenied) return accessDenied;

  const state = await readWechatComponentState();
  return NextResponse.json({
    config: getWechatComponentConfigStatus(),
    state: {
      hasTicket: Boolean(state.componentVerifyTicket),
      hasComponentAccessToken: Boolean(state.componentAccessToken),
      componentAccessTokenExpiresAt: state.componentAccessTokenExpiresAt,
      preAuthCodeExpiresAt: state.preAuthCodeExpiresAt,
      lastEvent: state.lastEvent,
      lastAuthorizationExchange: state.lastAuthorizationExchange,
      authorizers: state.authorizers.map((item) => ({
        authorizerAppId: item.authorizerAppId,
        authorizedAt: item.authorizedAt,
        updatedAt: item.updatedAt,
        status: item.status,
        hasRefreshToken: Boolean(item.authorizerRefreshToken),
        latestUpload: item.latestUpload,
        latestAudit: item.latestAudit,
        latestRelease: item.latestRelease,
      })),
    },
    storage: {
      stateFile: getWechatComponentStateFile(),
    },
  });
}
