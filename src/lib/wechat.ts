// 微信小程序码登录工具函数
import { MiniAppConfig } from './miniapp-config';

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

// 生成小程序码（带详细错误信息）
export async function generateMiniProgramQRCodeVerbose(
  scene: string,
  config: MiniAppConfig
): Promise<{ success: boolean; buffer?: Buffer; error?: string }> {
  if (!isWeChatConfigured(config)) {
    return { success: false, error: '微信小程序配置不完整' };
  }

  try {
    const envVersion = process.env.WECHAT_MINIAPP_ENV_VERSION || 'release';
    const page = process.env.WECHAT_SCAN_LOGIN_PAGE || 'pages/scan-login/scan-login';
    const checkPath = process.env.WECHAT_SCAN_LOGIN_CHECK_PATH === 'true';

    // 1. 获取 access_token
    const tokenUrl = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${config.appId}&secret=${config.secret}`;
    const tokenRes = await fetch(tokenUrl, { signal: AbortSignal.timeout(10000) });
    const tokenData = await tokenRes.json();

    if (tokenData.errcode) {
      console.error(`[WeChat] 获取 access_token 失败 (${config.id}):`, tokenData.errmsg);
      return { success: false, error: `微信 Token 获取失败: ${tokenData.errmsg} (原因为:${tokenData.errcode})` };
    }

    const accessToken = tokenData.access_token;

    // 2. 生成小程序码
    const qrCodeUrl = `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${accessToken}`;
    const qrRes = await fetch(qrCodeUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scene: scene,
        page,
        check_path: checkPath,
        env_version: envVersion,
        width: 280
      })
    });

    const contentType = qrRes.headers.get('content-type');
    if (contentType && contentType.includes('image')) {
      const arrayBuffer = await qrRes.arrayBuffer();
      return { success: true, buffer: Buffer.from(arrayBuffer) };
    } else {
      const errorData = await qrRes.json();
      console.error(`[WeChat] 生成小程序码失败 (${config.id}):`, errorData);
      return { success: false, error: `微信二维码生成失败: ${errorData.errmsg || '未知错误'} (errcode: ${errorData.errcode})` };
    }
  } catch (error) {
    console.error(`[WeChat] 生成小程序码异常 (${config.id}):`, error);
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

interface CreateLoginSceneOptions {
  meta?: ScanLoginRequestMeta;
  allowLegacyFallback?: boolean;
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
  options?: CreateLoginSceneOptions
): Promise<CreateLoginSceneResult | CreateLoginSceneError> {
  const { meta, allowLegacyFallback = true } = options ?? {};

  try {
    const requestOnce = async (
      requestMeta?: ScanLoginRequestMeta
    ): Promise<{ ok: true; scene: string; expiresIn: number } | { ok: false; message: string }> => {
      const res = await fetch(`${apiUrl}/api/scan-login/create`, {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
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
      const expiresInRaw = data.expiresIn;
      const expiresIn = typeof expiresInRaw === 'number' ? expiresInRaw : Number(expiresInRaw) || 300;
      if (!scene) return { ok: false, message: '缺少 scene' };

      return { ok: true, scene, expiresIn };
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
  options?: { meta?: ScanLoginRequestMeta; allowLegacyFallback?: boolean }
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
        signal: AbortSignal.timeout(10000),
      });
      const raw = await parseJsonIfPossible(res);
      const data = isObjectRecord(raw) ? raw : null;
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
    const failureStatus = data?.status as unknown;
    if (failureStatus === 'expired') return { status: 'expired', message: failureMessage };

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
      const failureStatus2 = data2?.status as unknown;
      if (failureStatus2 === 'expired') return { status: 'expired', message: failureMessage2 };
      return { status: 'pending', message: failureMessage2 };
    }

    return { status: 'pending', message: failureMessage };
  } catch (error) {
    console.error('查询登录状态失败:', error);
    return { status: 'pending', message: '网络错误' };
  }
}
