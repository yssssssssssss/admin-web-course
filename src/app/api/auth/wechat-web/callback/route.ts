import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { type SessionUser, SESSION_COOKIE_NAME, encodeSession } from '@/lib/session';
import { generateJwt, JWT_COOKIE_NAME } from '@/lib/jwt';
import {
  WECHAT_WEB_STATE_COOKIE,
  assertWechatWebConfig,
  createWechatWebTraceId,
  exchangeWechatWebCode,
  getRequestBaseUrl,
} from '@/lib/wechat-web';

export const runtime = 'nodejs';

const WECHAT_WEB_DIAGNOSTIC_LOG = process.env.WECHAT_WEB_DIAGNOSTIC_LOG || '/tmp/admin-web-wechat-web-unbound.log';

function redirectLogin(baseUrl: string, reason: string, traceId?: string) {
  const loginUrl = new URL('/login', baseUrl);
  loginUrl.searchParams.set('error', reason);
  if (traceId) loginUrl.searchParams.set('trace', traceId);
  const response = NextResponse.redirect(loginUrl);
  response.cookies.delete(WECHAT_WEB_STATE_COOKIE);
  return response;
}

function writeUnboundDiagnostic(entry: Record<string, string>) {
  const line = JSON.stringify({ time: new Date().toISOString(), ...entry });
  fs.appendFileSync(WECHAT_WEB_DIAGNOSTIC_LOG, `${line}\n`, { encoding: 'utf8' });
  console.error(`[wechat-web-unbound] ${line}`);
}

export async function GET(request: NextRequest) {
  const baseUrl = getRequestBaseUrl(request) || request.nextUrl.origin;
  const code = request.nextUrl.searchParams.get('code') || '';
  const state = request.nextUrl.searchParams.get('state') || '';
  const expectedState = request.cookies.get(WECHAT_WEB_STATE_COOKIE)?.value || '';

  if (!code) return redirectLogin(baseUrl, 'wechat_web_missing_code');
  if (!state || !expectedState || state !== expectedState) {
    return redirectLogin(baseUrl, 'wechat_web_state');
  }

  try {
    const config = assertWechatWebConfig(baseUrl);
    const token = await exchangeWechatWebCode(config, code);

    if (!token.unionid) {
      return redirectLogin(baseUrl, 'wechat_web_no_unionid');
    }

    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from('users')
      .select('user_id, user_name, avatar_url, phone, wx_avatar, wx_nickname, wechat_unionid')
      .eq('wechat_unionid', token.unionid);

    if (error) {
      console.error('[wechat-web] query user failed:', error);
      return redirectLogin(baseUrl, 'wechat_web_query_failed');
    }

    if (!data || data.length === 0) {
      const traceId = createWechatWebTraceId();
      writeUnboundDiagnostic({
        traceId,
        appId: config.appId,
        openid: token.openid,
        unionid: token.unionid,
        scope: token.scope || '',
        userAgent: request.headers.get('user-agent') || '',
      });
      return redirectLogin(baseUrl, 'wechat_web_unbound', traceId);
    }

    if (data.length > 1) {
      console.error('[wechat-web] duplicate unionid:', token.unionid);
      return redirectLogin(baseUrl, 'wechat_web_duplicate_user');
    }

    const user = data[0];
    const session: SessionUser = {
      userId: user.user_id,
      username: user.user_name,
      nickname: user.wx_nickname || user.user_name,
      avatarUrl: user.avatar_url || user.wx_avatar || '',
      phone: user.phone || '',
    };

    const jwt = generateJwt(session);
    const homeUrl = new URL('/home', baseUrl);
    const response = NextResponse.redirect(homeUrl);

    response.cookies.set(JWT_COOKIE_NAME, jwt, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    });
    response.cookies.set(SESSION_COOKIE_NAME, encodeSession(session), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    });
    response.cookies.delete(WECHAT_WEB_STATE_COOKIE);

    await supabase
      .from('users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('user_id', user.user_id);

    return response;
  } catch (error) {
    console.error('[wechat-web] callback failed:', error);
    return redirectLogin(baseUrl, 'wechat_web_failed');
  }
}
