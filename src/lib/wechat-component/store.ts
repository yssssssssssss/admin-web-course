import fs from 'fs/promises';
import os from 'os';
import path from 'path';

export interface WechatAuthorizerRecord {
  authorizerAppId: string;
  authorizerRefreshToken?: string;
  authorizerAccessToken?: string;
  authorizerAccessTokenExpiresAt?: number;
  authorizationCode?: string;
  authorizedAt: string;
  updatedAt: string;
  status: 'authorized' | 'unauthorized';
  latestUpload?: {
    templateId: number;
    userVersion: string;
    userDesc: string;
    extJson: string;
    uploadedAt: string;
  };
  latestAudit?: {
    auditId?: number;
    status?: number;
    reason?: string;
    screenShot?: string;
    submittedAt?: string;
    updatedAt: string;
  };
  latestRelease?: {
    releasedAt: string;
  };
}

export interface WechatComponentState {
  componentVerifyTicket?: string;
  componentAccessToken?: string;
  componentAccessTokenExpiresAt?: number;
  preAuthCode?: string;
  preAuthCodeExpiresAt?: number;
  lastEvent?: {
    infoType?: string;
    receivedAt: string;
    authorizerAppId?: string;
  };
  lastAuthorizationExchange?: {
    authorizerAppId?: string;
    infoType?: string;
    hasAuthorizationCode: boolean;
    hasRefreshToken?: boolean;
    error?: string;
    receivedAt: string;
  };
  authorizers: WechatAuthorizerRecord[];
}

const stateFile = process.env.WECHAT_COMPONENT_STATE_FILE
  || path.join(os.tmpdir(), 'admin-web-wechat-component-state.json');

const emptyState = (): WechatComponentState => ({
  authorizers: [],
});

export function getWechatComponentStateFile() {
  return stateFile;
}

export async function readWechatComponentState(): Promise<WechatComponentState> {
  try {
    // Created at runtime outside the bundle. Tracing the configurable path
    // as a project glob includes local environments and unrelated documents.
    const raw = await fs.readFile(/* turbopackIgnore: true */ stateFile, 'utf8');
    const parsed = JSON.parse(raw) as WechatComponentState;
    return {
      ...emptyState(),
      ...parsed,
      authorizers: Array.isArray(parsed.authorizers) ? parsed.authorizers : [],
    };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return emptyState();
    throw error;
  }
}

export async function writeWechatComponentState(state: WechatComponentState) {
  await fs.mkdir(path.dirname(stateFile), { recursive: true });
  await fs.writeFile(stateFile, JSON.stringify(state, null, 2), 'utf8');
}

export async function updateWechatComponentState(
  updater: (state: WechatComponentState) => WechatComponentState,
) {
  const current = await readWechatComponentState();
  const next = updater(current);
  await writeWechatComponentState(next);
  return next;
}

export async function saveVerifyTicket(ticket: string, infoType?: string) {
  const trimmedTicket = String(ticket || '').trim();
  if (!trimmedTicket) return readWechatComponentState();

  return updateWechatComponentState((state) => ({
    ...state,
    componentVerifyTicket: trimmedTicket,
    lastEvent: {
      infoType,
      receivedAt: new Date().toISOString(),
    },
  }));
}

export async function saveAuthorizationEvent(infoType: string, authorizerAppId?: string) {
  return updateWechatComponentState((state) => ({
    ...state,
    lastEvent: {
      infoType,
      authorizerAppId,
      receivedAt: new Date().toISOString(),
    },
  }));
}

export async function saveAuthorizationExchangeStatus({
  authorizerAppId,
  infoType,
  hasAuthorizationCode,
  hasRefreshToken,
  error,
}: {
  authorizerAppId?: string;
  infoType?: string;
  hasAuthorizationCode: boolean;
  hasRefreshToken?: boolean;
  error?: string;
}) {
  return updateWechatComponentState((state) => ({
    ...state,
    lastAuthorizationExchange: {
      authorizerAppId,
      infoType,
      hasAuthorizationCode,
      hasRefreshToken,
      error,
      receivedAt: new Date().toISOString(),
    },
  }));
}

export async function saveAuthorizer(record: Partial<WechatAuthorizerRecord> & Pick<WechatAuthorizerRecord, 'authorizerAppId'>) {
  return updateWechatComponentState((state) => {
    const existing = state.authorizers.find((item) => item.authorizerAppId === record.authorizerAppId);
    const authorizers = state.authorizers.filter((item) => item.authorizerAppId !== record.authorizerAppId);
    const cleanRecord = Object.fromEntries(
      Object.entries(record).filter(([, value]) => value !== undefined),
    ) as Partial<WechatAuthorizerRecord> & Pick<WechatAuthorizerRecord, 'authorizerAppId'>;
    authorizers.unshift({
      authorizedAt: existing?.authorizedAt || new Date().toISOString(),
      status: 'authorized',
      ...existing,
      ...cleanRecord,
      updatedAt: new Date().toISOString(),
    });
    return {
      ...state,
      authorizers,
    };
  });
}

export async function markAuthorizerUnauthorized(authorizerAppId: string) {
  const appId = String(authorizerAppId || '').trim();
  if (!appId) return readWechatComponentState();

  return updateWechatComponentState((state) => ({
    ...state,
    authorizers: state.authorizers.map((item) => (
      item.authorizerAppId === appId
        ? { ...item, status: 'unauthorized', updatedAt: new Date().toISOString() }
        : item
    )),
  }));
}

export async function saveAuthorizerUpload(
  authorizerAppId: string,
  upload: WechatAuthorizerRecord['latestUpload'],
) {
  return saveAuthorizer({
    authorizerAppId,
    latestUpload: upload,
  });
}

export async function saveAuthorizerAudit(
  authorizerAppId: string,
  audit: WechatAuthorizerRecord['latestAudit'],
) {
  return saveAuthorizer({
    authorizerAppId,
    latestAudit: audit,
  });
}

export async function saveAuthorizerRelease(
  authorizerAppId: string,
  release: WechatAuthorizerRecord['latestRelease'],
) {
  return saveAuthorizer({
    authorizerAppId,
    latestRelease: release,
  });
}
