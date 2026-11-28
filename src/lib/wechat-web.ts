import crypto from 'crypto';

const readEnv = (name: string) => String(process.env[name] || '').trim();

export const WECHAT_WEB_STATE_COOKIE = 'wechat_web_oauth_state';

export interface WechatWebConfig {
  appId: string;
  appSecret: string;
  callbackUrl: string;
}

export interface WechatWebToken {
  accessToken: string;
  openid: string;
  unionid?: string;
  scope?: string;
}

export function getRequestBaseUrl(request: Request) {
  const configuredBaseUrl = readEnv('NEXT_PUBLIC_BASE_URL');
  if (configuredBaseUrl) return configuredBaseUrl.replace(/\/$/, '');

  const forwardedHost = request.headers.get('x-forwarded-host');
  const host = forwardedHost || request.headers.get('host') || '';
  if (!host) return '';

  const forwardedProto = request.headers.get('x-forwarded-proto');
  const protocol = forwardedProto || (request.url.startsWith('https:') ? 'https' : 'http');

  return `${protocol}://${host}`.replace(/\/$/, '');
}

export function getWechatWebConfig(origin?: string): WechatWebConfig {
  const callbackUrl =
    readEnv('WECHAT_WEB_CALLBACK_URL') ||
    (origin ? `${origin.replace(/\/$/, '')}/api/auth/wechat-web/callback` : '');

  return {
    appId: readEnv('WECHAT_WEB_APPID'),
    appSecret: readEnv('WECHAT_WEB_APPSECRET'),
    callbackUrl,
  };
}

export function assertWechatWebConfig(origin?: string): WechatWebConfig {
  const config = getWechatWebConfig(origin);
  const missing: string[] = [];

  if (!config.appId) missing.push('WECHAT_WEB_APPID');
  if (!config.appSecret) missing.push('WECHAT_WEB_APPSECRET');
  if (!config.callbackUrl) missing.push('WECHAT_WEB_CALLBACK_URL');

  if (missing.length > 0) {
    throw new Error(`微信网页登录配置缺失: ${missing.join(', ')}`);
  }

  return config;
}

export function createWechatWebState() {
  return crypto.randomBytes(24).toString('base64url');
}

export function createWechatWebTraceId() {
  return crypto.randomBytes(8).toString('hex');
}

export function buildWechatWebAuthorizeUrl(config: WechatWebConfig, state: string) {
  const query = new URLSearchParams({
    appid: config.appId,
    redirect_uri: config.callbackUrl,
    response_type: 'code',
    scope: 'snsapi_login',
    state,
  });

  return `https://open.weixin.qq.com/connect/qrconnect?${query.toString()}#wechat_redirect`;
}

export async function exchangeWechatWebCode(config: WechatWebConfig, code: string): Promise<WechatWebToken> {
  const query = new URLSearchParams({
    appid: config.appId,
    secret: config.appSecret,
    code,
    grant_type: 'authorization_code',
  });

  const response = await fetch(`https://api.weixin.qq.com/sns/oauth2/access_token?${query.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });
  const data = await response.json() as Record<string, unknown>;

  if (!response.ok || data.errcode) {
    const errcode = data.errcode ? ` (${data.errcode})` : '';
    const errmsg = typeof data.errmsg === 'string' ? data.errmsg : `HTTP ${response.status}`;
    throw new Error(`微信网页登录换取 access_token 失败: ${errmsg}${errcode}`);
  }

  const accessToken = typeof data.access_token === 'string' ? data.access_token : '';
  const openid = typeof data.openid === 'string' ? data.openid : '';
  if (!accessToken || !openid) {
    throw new Error('微信网页登录响应缺少 access_token 或 openid');
  }

  return {
    accessToken,
    openid,
    unionid: typeof data.unionid === 'string' ? data.unionid : undefined,
    scope: typeof data.scope === 'string' ? data.scope : undefined,
  };
}
