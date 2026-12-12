import { assertWechatComponentConfig } from './config';
import {
  readWechatComponentState,
  updateWechatComponentState,
  saveAuthorizer,
  saveAuthorizerAudit,
  saveAuthorizerRelease,
  saveAuthorizerUpload,
} from './store';

function assertOkJson(data: Record<string, unknown>, action: string) {
  const errcode = Number(data.errcode || 0);
  if (errcode !== 0) {
    const errmsg = typeof data.errmsg === 'string' ? data.errmsg : '未知错误';
    throw new Error(`${action}失败: ${errmsg} (${errcode})`);
  }
}

async function postWechatApi<T extends Record<string, unknown>>(
  url: string,
  body: Record<string, unknown>,
  action: string,
): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json() as Record<string, unknown>;

  if (!response.ok) {
    throw new Error(`${action}失败: HTTP ${response.status}`);
  }
  assertOkJson(data, action);
  return data as T;
}

async function getWechatApi<T extends Record<string, unknown>>(
  url: string,
  action: string,
): Promise<T> {
  const response = await fetch(url, { method: 'GET' });
  const data = await response.json() as Record<string, unknown>;

  if (!response.ok) {
    throw new Error(`${action}失败: HTTP ${response.status}`);
  }
  assertOkJson(data, action);
  return data as T;
}

export async function getComponentAccessToken() {
  const config = assertWechatComponentConfig();
  const state = await readWechatComponentState();
  const now = Date.now();

  if (state.componentAccessToken && state.componentAccessTokenExpiresAt && state.componentAccessTokenExpiresAt > now + 60_000) {
    return state.componentAccessToken;
  }
  if (!state.componentVerifyTicket) {
    throw new Error('尚未收到微信 component_verify_ticket，请先在微信开放平台开启 Ticket 推送');
  }

  const data = await postWechatApi<{
    component_access_token: string;
    expires_in: number;
  }>(
    'https://api.weixin.qq.com/cgi-bin/component/api_component_token',
    {
      component_appid: config.appId,
      component_appsecret: config.appSecret,
      component_verify_ticket: state.componentVerifyTicket,
    },
    '获取 component_access_token',
  );

  const token = String(data.component_access_token || '');
  const expiresIn = Number(data.expires_in || 7200);
  if (!token) throw new Error('微信未返回 component_access_token');

  await updateWechatComponentState((current) => ({
    ...current,
    componentAccessToken: token,
    componentAccessTokenExpiresAt: Date.now() + Math.max(0, expiresIn - 300) * 1000,
  }));

  return token;
}

export async function createPreAuthCode() {
  const config = assertWechatComponentConfig();
  const componentAccessToken = await getComponentAccessToken();
  const data = await postWechatApi<{
    pre_auth_code: string;
    expires_in: number;
  }>(
    `https://api.weixin.qq.com/cgi-bin/component/api_create_preauthcode?component_access_token=${componentAccessToken}`,
    { component_appid: config.appId },
    '获取 pre_auth_code',
  );

  const code = String(data.pre_auth_code || '');
  const expiresIn = Number(data.expires_in || 600);
  if (!code) throw new Error('微信未返回 pre_auth_code');

  await updateWechatComponentState((current) => ({
    ...current,
    preAuthCode: code,
    preAuthCodeExpiresAt: Date.now() + Math.max(0, expiresIn - 60) * 1000,
  }));

  return {
    preAuthCode: code,
    expiresIn,
  };
}

export async function buildAuthorizationUrl() {
  const config = assertWechatComponentConfig();
  const { preAuthCode, expiresIn } = await createPreAuthCode();
  const redirectUri = buildCallbackUrl();
  const query = new URLSearchParams({
    component_appid: config.appId,
    pre_auth_code: preAuthCode,
    redirect_uri: redirectUri,
    auth_type: '2',
  });

  return {
    authUrl: `https://mp.weixin.qq.com/cgi-bin/componentloginpage?${query.toString()}`,
    expiresIn,
  };
}

export function buildCallbackUrl() {
  const config = assertWechatComponentConfig();
  return `${config.callbackBaseUrl.replace(/\/$/, '')}/api/wechat/component/callback`;
}

export function buildLaunchUrl(authUrl: string) {
  const config = assertWechatComponentConfig();
  const query = new URLSearchParams({ target: authUrl });
  return `${config.callbackBaseUrl.replace(/\/$/, '')}/wechat-component-launch?${query.toString()}`;
}

export async function exchangeAuthorizationCode(authCode: string) {
  const config = assertWechatComponentConfig();
  const componentAccessToken = await getComponentAccessToken();
  const data = await postWechatApi<{
    authorization_info?: {
      authorizer_appid?: string;
      authorizer_refresh_token?: string;
    };
  }>(
    `https://api.weixin.qq.com/cgi-bin/component/api_query_auth?component_access_token=${componentAccessToken}`,
    {
      component_appid: config.appId,
      authorization_code: authCode,
    },
    '换取授权信息',
  );

  const info = data.authorization_info || {};
  const authorizerAppId = String(info.authorizer_appid || '');
  if (!authorizerAppId) throw new Error('微信未返回 authorizer_appid');

  await saveAuthorizer({
    authorizerAppId,
    authorizerRefreshToken: info.authorizer_refresh_token,
    authorizationCode: authCode,
    authorizedAt: new Date().toISOString(),
    status: 'authorized',
  });

  return {
    authorizerAppId,
    hasRefreshToken: Boolean(info.authorizer_refresh_token),
  };
}

interface RemoteAuthorizer {
  authorizer_appid: string;
  refresh_token?: string;
  auth_time?: number;
}

export async function syncAuthorizerList() {
  const config = assertWechatComponentConfig();
  const componentAccessToken = await getComponentAccessToken();
  const before = await readWechatComponentState();
  const initial = new Map(before.authorizers.map(item => [item.authorizerAppId, item]));
  const incoming = new Map<string, RemoteAuthorizer>();
  let total: number | undefined;
  let offset = 0;

  // Fetch outside the write lock. Never commit a partial or unstable snapshot.
  do {
    const data = await postWechatApi<{ total_count: number; list?: RemoteAuthorizer[] }>(
      `https://api.weixin.qq.com/cgi-bin/component/api_get_authorizer_list?component_access_token=${componentAccessToken}`,
      { component_appid: config.appId, offset, count: 500 },
      '同步已授权小程序列表',
    );
    if (!Number.isSafeInteger(data.total_count) || data.total_count < 0 ||
        (total !== undefined && data.total_count !== total)) {
      throw new Error('微信授权总数无效或已变化，请重新同步');
    }
    total = data.total_count;
    const page = data.list ?? [];
    if (!Array.isArray(page) || (!page.length && offset < total) || offset + page.length > total) {
      throw new Error('微信授权列表不完整，请重新同步');
    }
    for (const item of page) {
      const id = item.authorizer_appid?.trim();
      if (!id || incoming.has(id)) throw new Error('微信授权记录缺失或重复，请重新同步');
      incoming.set(id, item);
    }
    offset += page.length;
  } while (offset < total);

  let syncedCount = 0;
  if (incoming.size) {
    await updateWechatComponentState(state => {
      const current = new Map(state.authorizers.map(item => [item.authorizerAppId, item]));
      const merged = [];
      const now = new Date().toISOString();
      for (const [id, remote] of incoming) {
        const previous = initial.get(id);
        const latest = current.get(id);
        // A callback or token refresh during pagination wins over the remote snapshot.
        if (previous?.status !== latest?.status ||
            previous?.authorizerRefreshToken !== latest?.authorizerRefreshToken ||
            previous?.authorizedAt !== latest?.authorizedAt) continue;

        const authorizedAt = remote.auth_time
          ? new Date(Number(remote.auth_time) * 1000).toISOString()
          : latest?.authorizedAt ?? now;
        merged.push({
          ...latest,
          authorizerAppId: id,
          authorizerRefreshToken: remote.refresh_token || latest?.authorizerRefreshToken,
          authorizedAt, updatedAt: now, status: 'authorized' as const,
        });
        current.delete(id);
      }
      syncedCount = merged.length;
      // Match the previous single-record prepend order. Retain local-only history.
      return { ...state, authorizers: [...merged.reverse(), ...current.values()] };
    });
  }
  return { totalCount: total, syncedCount };
}

export async function getAuthorizerAccessToken(authorizerAppId: string) {
  const config = assertWechatComponentConfig();
  const state = await readWechatComponentState();
  const now = Date.now();
  const authorizer = state.authorizers.find((item) => item.authorizerAppId === authorizerAppId);

  if (!authorizer || authorizer.status !== 'authorized') {
    throw new Error('未找到已授权小程序，请先完成授权或同步授权列表');
  }
  if (authorizer.authorizerAccessToken && authorizer.authorizerAccessTokenExpiresAt && authorizer.authorizerAccessTokenExpiresAt > now + 60_000) {
    return authorizer.authorizerAccessToken;
  }
  if (!authorizer.authorizerRefreshToken) {
    throw new Error('缺少 authorizer_refresh_token，请重新授权或同步授权列表');
  }

  const componentAccessToken = await getComponentAccessToken();
  const data = await postWechatApi<{
    authorizer_access_token: string;
    expires_in: number;
    authorizer_refresh_token?: string;
  }>(
    `https://api.weixin.qq.com/cgi-bin/component/api_authorizer_token?component_access_token=${componentAccessToken}`,
    {
      component_appid: config.appId,
      authorizer_appid: authorizer.authorizerAppId,
      authorizer_refresh_token: authorizer.authorizerRefreshToken,
    },
    '获取 authorizer_access_token',
  );

  const accessToken = String(data.authorizer_access_token || '');
  if (!accessToken) throw new Error('微信未返回 authorizer_access_token');

  await saveAuthorizer({
    authorizerAppId: authorizer.authorizerAppId,
    authorizerAccessToken: accessToken,
    authorizerAccessTokenExpiresAt: Date.now() + Math.max(0, Number(data.expires_in || 7200) - 300) * 1000,
    authorizerRefreshToken: data.authorizer_refresh_token || authorizer.authorizerRefreshToken,
  });

  return accessToken;
}

export async function uploadTrialVersion({
  authorizerAppId,
  templateId,
  userVersion,
  userDesc,
  extJson,
}: {
  authorizerAppId: string;
  templateId: number;
  userVersion: string;
  userDesc: string;
  extJson: string;
}) {
  const accessToken = await getAuthorizerAccessToken(authorizerAppId);
  const trimmedVersion = String(userVersion || '').trim();
  const trimmedDesc = String(userDesc || '').trim();
  const trimmedExtJson = String(extJson || '{}').trim();

  if (!Number.isInteger(templateId) || templateId < 0) {
    throw new Error('template_id 必须是非负整数');
  }
  if (!trimmedVersion) throw new Error('版本号不能为空');
  if (!trimmedDesc) throw new Error('版本描述不能为空');

  try {
    JSON.parse(trimmedExtJson);
  } catch {
    throw new Error('ext_json 必须是合法 JSON 字符串');
  }

  await postWechatApi<Record<string, unknown>>(
    `https://api.weixin.qq.com/wxa/commit?access_token=${accessToken}`,
    {
      template_id: templateId,
      ext_json: trimmedExtJson,
      user_version: trimmedVersion,
      user_desc: trimmedDesc,
    },
    '上传体验版',
  );

  const uploadedAt = new Date().toISOString();
  await saveAuthorizerUpload(authorizerAppId, {
    templateId,
    userVersion: trimmedVersion,
    userDesc: trimmedDesc,
    extJson: trimmedExtJson,
    uploadedAt,
  });

  return { uploadedAt };
}

export async function getTrialQrcode(authorizerAppId: string, path?: string) {
  const accessToken = await getAuthorizerAccessToken(authorizerAppId);
  const query = new URLSearchParams({ access_token: accessToken });
  const trimmedPath = String(path || '').trim();
  if (trimmedPath) query.set('path', trimmedPath);

  const response = await fetch(`https://api.weixin.qq.com/wxa/get_qrcode?${query.toString()}`);
  const contentType = response.headers.get('content-type') || '';
  const buffer = Buffer.from(await response.arrayBuffer());

  if (contentType.includes('application/json') || contentType.includes('text/plain')) {
    const data = JSON.parse(buffer.toString('utf8')) as Record<string, unknown>;
    assertOkJson(data, '获取体验二维码');
  }
  if (!response.ok) {
    throw new Error(`获取体验二维码失败: HTTP ${response.status}`);
  }

  return {
    contentType: contentType || 'image/jpeg',
    buffer,
  };
}

export async function submitAudit({
  authorizerAppId,
  itemList,
  previewInfo,
  versionDesc,
  feedbackInfo,
  feedbackStuff,
  ugcDeclare,
}: {
  authorizerAppId: string;
  itemList: unknown;
  previewInfo?: unknown;
  versionDesc?: string;
  feedbackInfo?: string;
  feedbackStuff?: string;
  ugcDeclare?: unknown;
}) {
  const accessToken = await getAuthorizerAccessToken(authorizerAppId);
  if (!Array.isArray(itemList) || itemList.length === 0) {
    throw new Error('item_list 必须是非空数组');
  }

  const body: Record<string, unknown> = {
    item_list: itemList,
  };
  if (previewInfo !== undefined) body.preview_info = previewInfo;
  if (versionDesc) body.version_desc = versionDesc;
  if (feedbackInfo) body.feedback_info = feedbackInfo;
  if (feedbackStuff) body.feedback_stuff = feedbackStuff;
  if (ugcDeclare !== undefined) body.ugc_declare = ugcDeclare;

  const data = await postWechatApi<{ auditid?: number | string }>(
    `https://api.weixin.qq.com/wxa/submit_audit?access_token=${accessToken}`,
    body,
    '提交审核',
  );

  const auditId = Number(data.auditid);
  if (!Number.isFinite(auditId)) throw new Error('微信未返回 auditid');

  const submittedAt = new Date().toISOString();
  await saveAuthorizerAudit(authorizerAppId, {
    auditId,
    submittedAt,
    updatedAt: submittedAt,
  });

  return { auditId, submittedAt };
}

export async function getLatestAuditStatus(authorizerAppId: string) {
  const accessToken = await getAuthorizerAccessToken(authorizerAppId);
  const data = await getWechatApi<{
    auditid?: number | string;
    status?: number;
    reason?: string;
    ScreenShot?: string;
    screenshot?: string;
  }>(
    `https://api.weixin.qq.com/wxa/get_latest_auditstatus?access_token=${accessToken}`,
    '查询最新审核状态',
  );

  const auditId = data.auditid === undefined ? undefined : Number(data.auditid);
  const status = data.status === undefined ? undefined : Number(data.status);
  const updatedAt = new Date().toISOString();

  await saveAuthorizerAudit(authorizerAppId, {
    auditId: Number.isFinite(auditId) ? auditId : undefined,
    status: Number.isFinite(status) ? status : undefined,
    reason: typeof data.reason === 'string' ? data.reason : undefined,
    screenShot: typeof data.ScreenShot === 'string' ? data.ScreenShot : typeof data.screenshot === 'string' ? data.screenshot : undefined,
    updatedAt,
  });

  return {
    auditId: Number.isFinite(auditId) ? auditId : undefined,
    status: Number.isFinite(status) ? status : undefined,
    reason: typeof data.reason === 'string' ? data.reason : '',
    screenShot: typeof data.ScreenShot === 'string' ? data.ScreenShot : typeof data.screenshot === 'string' ? data.screenshot : '',
    updatedAt,
  };
}

export async function releaseApprovedVersion(authorizerAppId: string) {
  const accessToken = await getAuthorizerAccessToken(authorizerAppId);
  await postWechatApi<Record<string, unknown>>(
    `https://api.weixin.qq.com/wxa/release?access_token=${accessToken}`,
    {},
    '发布上线',
  );

  const releasedAt = new Date().toISOString();
  await saveAuthorizerRelease(authorizerAppId, { releasedAt });

  return { releasedAt };
}
