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

// 生成小程序码
export async function generateMiniProgramQRCode(
  scene: string,
  config: MiniAppConfig
): Promise<Buffer | null> {
  if (!isWeChatConfigured(config)) {
    console.error('微信小程序配置不完整:', config);
    return null;
  }

  try {
    const envVersion =
      process.env.WECHAT_MINIAPP_ENV_VERSION || 'release';
    const page = process.env.WECHAT_SCAN_LOGIN_PAGE || 'pages/scan-login/scan-login';
    const checkPath = process.env.WECHAT_SCAN_LOGIN_CHECK_PATH === 'true';

    // 1. 获取 access_token
    const tokenUrl = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${config.appId}&secret=${config.secret}`;
    const tokenRes = await fetch(tokenUrl);
    const tokenData = await tokenRes.json();

    if (tokenData.errcode) {
      console.error('获取 access_token 失败:', tokenData.errmsg);
      return null;
    }

    const accessToken = tokenData.access_token;

    // 2. 生成小程序码
    // 使用 wxacode.getUnlimited 接口，可以生成无限数量的小程序码
    const qrCodeUrl = `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${accessToken}`;

    const qrRes = await fetch(qrCodeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scene: scene, // scene 参数最大 32 字符
        page,
        check_path: checkPath,
        env_version: envVersion,
        width: 280
      })
    });

    // 检查返回的是否是图片
    const contentType = qrRes.headers.get('content-type');
    if (contentType && contentType.includes('image')) {
      const buffer = await qrRes.arrayBuffer();
      return Buffer.from(buffer);
    } else {
      // 返回的是 JSON 错误信息
      const errorData = await qrRes.json();
      console.error('生成小程序码失败:', errorData);
      return null;
    }
  } catch (error) {
    console.error('生成小程序码异常:', error);
    return null;
  }
}

// 创建登录场景（调用小程序后端）
export async function createLoginScene(
  apiUrl: string,
  meta?: { miniAppId?: string; wechatAppId?: string }
): Promise<{ scene: string; expiresIn: number } | null> {
  try {
    const requestOnce = async (
      requestMeta?: { miniAppId?: string; wechatAppId?: string }
    ): Promise<{ ok: true; scene: string; expiresIn: number } | { ok: false; message: string }> => {
      const res = await fetch(`${apiUrl}/api/scan-login/create`, {
        method: 'POST',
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
    if (!first.ok && meta) {
      const second = await requestOnce(undefined);
      if (second.ok) return { scene: second.scene, expiresIn: second.expiresIn };
    }
    if (first.ok) return { scene: first.scene, expiresIn: first.expiresIn };
    return null;
  } catch (error) {
    console.error('创建登录场景失败:', error);
    return null;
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
  meta?: { miniAppId?: string; wechatAppId?: string }
): Promise<ScanLoginStatus> {
  try {
    const requestOnce = async (
      requestMeta?: { miniAppId?: string; wechatAppId?: string }
    ): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; message: string }> => {
      const query = new URLSearchParams({ scene });
      if (requestMeta?.miniAppId) query.set('miniAppId', requestMeta.miniAppId);
      if (requestMeta?.wechatAppId) query.set('wechatAppId', requestMeta.wechatAppId);

      const res = await fetch(`${apiUrl}/api/scan-login/status?${query.toString()}`);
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

    if (meta) {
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
