// 微信小程序码登录工具函数
import type { MiniAppConfig } from './miniapp-config';

function requestSignal(caller?: AbortSignal) {
  const limit = AbortSignal.timeout(10000);
  return caller ? AbortSignal.any([caller, limit]) : limit;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readErrorMessage(data: Record<string, unknown>): string | undefined {
  const error = data.error;
  if (typeof error === 'string' && error) return error;
  const message = data.message;
  if (typeof message === 'string' && message) return message;
  return undefined;
}

async function parseJsonIfPossible(res: Response): Promise<unknown | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

// 检查小程序配置是否完整
export function isWeChatConfigured(config: MiniAppConfig): boolean {
  return !!(config.appId && config.secret && config.apiUrl);
}

interface AccessToken {
  value: string;
  refreshAt: number;
}

// Only the server's WeChat credential is shared. Scenes and images belong to
// individual login attempts, even when two selectors point to the same AppID.
const tokens = new Map<string, AccessToken>();
const refreshes = new Map<string, Promise<AccessToken>>();

class TokenError extends Error {}

async function requestToken(config: MiniAppConfig): Promise<AccessToken> {
  const query = new URLSearchParams({
    grant_type: 'client_credential', appid: config.appId, secret: config.secret,
  });
  const start = Date.now();
  const response = await fetch(`https://api.weixin.qq.com/cgi-bin/token?${query}`, {
    // The refresh belongs to every waiter, not to the first browser request.
    cache: 'no-store', signal: requestSignal(),
  });
  const data = await response.json();
  if (!response.ok || !isObjectRecord(data) || Number(data.errcode ?? 0) !== 0 ||
      typeof data.access_token !== 'string' || !data.access_token.trim()) {
    const code = Number(data?.errcode);
    throw new TokenError(Number.isInteger(code) && code !== 0 ? `微信 Token 获取失败（${code}）` : '微信 Token 获取失败');
  }
  const ttl = Number(data.expires_in) * 1000;
  const refreshAt = Number.isFinite(ttl) && ttl > 0 ? start + ttl - Math.min(300000, ttl / 10) : 0;
  return { value: data.access_token, refreshAt };
}

function getToken(config: MiniAppConfig): Promise<AccessToken> {
  const { appId } = config;
  const current = tokens.get(appId);
  if (current && current.refreshAt > Date.now()) return Promise.resolve(current);
  const pending = refreshes.get(appId);
  if (pending) return pending;
  tokens.delete(appId);
  const refresh = requestToken(config).then(token => {
    if (token.refreshAt > Date.now()) tokens.set(appId, token);
    return token;
  }).finally(() => refreshes.delete(appId));
  refreshes.set(appId, refresh);
  return refresh;
}

// 生成小程序码（带详细错误信息）
export async function generateMiniProgramQRCodeVerbose(
  scene: string,
  config: MiniAppConfig,
  signal?: AbortSignal
): Promise<{ success: boolean; buffer?: Buffer; error?: string }> {
  if (!isWeChatConfigured(config)) {
    return { success: false, error: '微信小程序配置不完整' };
  }

  try {
    const envVersion = process.env.WECHAT_MINIAPP_ENV_VERSION || 'release';
    const page = process.env.WECHAT_SCAN_LOGIN_PAGE || 'pages/scan-login/scan-login';
    const checkPath = process.env.WECHAT_SCAN_LOGIN_CHECK_PATH === 'true';

    const body = JSON.stringify({ scene, page, check_path: checkPath, env_version: envVersion, width: 280 });
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      const token = await getToken(config);
      signal?.throwIfAborted();
      const qrCodeUrl = `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${encodeURIComponent(token.value)}`;
      const response = await fetch(qrCodeUrl, {
        method: 'POST', cache: 'no-store', signal: requestSignal(signal),
        headers: { 'Content-Type': 'application/json' }, body,
      });
      if (response.ok && response.headers.get('content-type')?.startsWith('image/')) {
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length) return { success: true, buffer };
        return { success: false, error: '微信未返回二维码图片' };
      }

      const data = await response.json();
      const code = Number(data?.errcode);
      if (code === 40001 || code === 40014 || code === 42001) {
        // A late rejection of the previous generation must not evict its replacement.
        if (tokens.get(config.appId) === token) tokens.delete(config.appId);
        if (attempt === 0) continue;
      }
      return { success: false, error: Number.isInteger(code) ? `微信二维码生成失败（${code}）` : '微信二维码生成失败' };
    }
  } catch (error) {
    // Network errors may include the full URL, including secret or access_token.
    if (error instanceof TokenError) return { success: false, error: error.message };
    return { success: false, error: '生成二维码时发生异常，请检查网络或配置' };
  }
}

// 生成小程序码
export async function generateMiniProgramQRCode(
  scene: string,
  config: MiniAppConfig
): Promise<Buffer | null> {
  const result = await generateMiniProgramQRCodeVerbose(scene, config);
  return result.success ? result.buffer! : null;
}

// 创建登录场景（调用小程序后端）
interface ScanLoginRequestMeta {
  miniAppId?: string;
  wechatAppId?: string;
}

interface ScanRequestOptions {
  meta?: ScanLoginRequestMeta;
  allowLegacyFallback?: boolean;
  signal?: AbortSignal;
}

interface CreateLoginSceneResult {
  success: true;
  scene: string;
  expiresIn: number;
}

interface CreateLoginSceneError {
  success: false;
  error: string;
}

export async function createLoginScene(
  apiUrl: string,
  options?: ScanRequestOptions
): Promise<CreateLoginSceneResult | CreateLoginSceneError> {
  const { meta, allowLegacyFallback = true } = options ?? {};

  try {
    const requestOnce = async (
      requestMeta?: ScanLoginRequestMeta
    ): Promise<{ ok: true; scene: string; expiresIn: number } | { ok: false; message: string }> => {
      const res = await fetch(`${apiUrl}/api/scan-login/create`, {
        method: 'POST',
        signal: requestSignal(options?.signal),
        headers: { 'Content-Type': 'application/json' },
        body: requestMeta ? JSON.stringify(requestMeta) : undefined
      });

      const raw = await parseJsonIfPossible(res);
      const data = isObjectRecord(raw) ? raw : null;
      if (!res.ok) {
        const message = (data ? readErrorMessage(data) : undefined) || `HTTP ${res.status}`;
        return { ok: false, message };
      }
      if (!data || data.success !== true) {
        const message = (data ? readErrorMessage(data) : undefined) || '创建失败';
        return { ok: false, message };
      }

      const sceneRaw = data.scene;
      const scene = typeof sceneRaw === 'string' ? sceneRaw : String(sceneRaw || '');
      const expiresIn = Number(data.expiresIn ?? 300);
      if (!scene) return { ok: false, message: '缺少 scene' };
      return { ok: true, scene, expiresIn: Number.isFinite(expiresIn) ? expiresIn : 0 };
    };

    const first = await requestOnce(meta);
    if (!first.ok && meta && allowLegacyFallback) {
      const second = await requestOnce(undefined);
      if (second.ok) return { success: true, scene: second.scene, expiresIn: second.expiresIn };
      return { success: false, error: second.message };
    }
    if (first.ok) return { success: true, scene: first.scene, expiresIn: first.expiresIn };
    return { success: false, error: first.message };
  } catch (error) {
    if (options?.signal?.aborted) return { success: false, error: '扫码登录请求已取消' };
    console.error('创建登录场景失败:', error);
    return { success: false, error: error instanceof Error && error.name === 'TimeoutError'
      ? '创建登录场景超时，请稍后重试'
      : '无法连接扫码登录服务，请稍后重试' };
  }
}

// 查询登录状态（调用小程序后端）
export interface ScanLoginStatus {
  status: 'pending' | 'scanned' | 'confirmed' | 'expired' | 'success';
  user?: {
    userId: string;
    username: string;
    phone?: string;
    role?: string;
    avatarUrl?: string;
    appId?: string; // 新增：用户所属的小程序
  };
  message?: string;
}

export async function checkLoginStatus(
  scene: string,
  apiUrl: string,
  options?: ScanRequestOptions
): Promise<ScanLoginStatus> {
  const { meta, allowLegacyFallback = true } = options ?? {};

  try {
    const requestOnce = async (
      requestMeta?: ScanLoginRequestMeta
    ): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; message: string }> => {
      const query = new URLSearchParams({ scene });
      if (requestMeta?.miniAppId) query.set('miniAppId', requestMeta.miniAppId);
      if (requestMeta?.wechatAppId) query.set('wechatAppId', requestMeta.wechatAppId);

      const res = await fetch(`${apiUrl}/api/scan-login/status?${query.toString()}`, {
        cache: 'no-store', signal: requestSignal(options?.signal),
      });
      const raw = await parseJsonIfPossible(res);
      const data = isObjectRecord(raw) ? raw : null;
      if (res.status === 410 || data?.status === 'expired') {
        return { ok: true, data: { success: true, status: 'expired', message: '二维码已过期' } };
      }
      if (!res.ok) {
        const message = (data ? readErrorMessage(data) : undefined) || `HTTP ${res.status}`;
        return { ok: false, message };
      }
      if (!data) return { ok: false, message: '无响应数据' };
      return { ok: true, data };
    };

    const first = await requestOnce(meta);
    const data = first.ok ? first.data : null;
    if (data?.success === true) {
      return {
        status: data.status as ScanLoginStatus['status'],
        user: data.user as ScanLoginStatus['user'],
        message: typeof data.message === 'string' ? data.message : undefined
      };
    }

    const failureMessage = (data ? readErrorMessage(data) : undefined) || (!first.ok ? first.message : '查询失败');
    if (meta && allowLegacyFallback) {
      const second = await requestOnce(undefined);
      const data2 = second.ok ? second.data : null;
      if (data2?.success === true) {
        return {
          status: data2.status as ScanLoginStatus['status'],
          user: data2.user as ScanLoginStatus['user'],
          message: typeof data2.message === 'string' ? data2.message : undefined
        };
      }
      const failureMessage2 =
        (data2 ? readErrorMessage(data2) : undefined) || (!second.ok ? second.message : '查询失败');
      return { status: 'pending', message: failureMessage2 };
    }

    return { status: 'pending', message: failureMessage };
  } catch (error) {
    if (options?.signal?.aborted) return { status: 'pending' };
    console.error('查询登录状态失败:', error);
    return { status: 'pending', message: '网络错误' };
  }
}
