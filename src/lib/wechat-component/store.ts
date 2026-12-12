import fs from 'fs/promises';
import { randomUUID } from 'node:crypto';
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

async function writeWechatComponentState(state: WechatComponentState) {
  await fs.mkdir(path.dirname(stateFile), { recursive: true });
  const tmp = stateFile + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(tmp, JSON.stringify(state), {flag: 'wx', mode: 0o600});
    await fs.rename(tmp, stateFile);
  } catch (error) {
    await fs.unlink(tmp).catch(() => undefined);
    throw error;
  }
}

// Route bundles can load separate module instances. Serialize read-modify-write
// across them in one Node process. Multiple processes require shared storage.
const shared = globalThis as typeof globalThis & { wechatStateWrite?: Promise<void> };

export async function updateWechatComponentState(
  updater: (state: WechatComponentState) => WechatComponentState,
) {
  const operation = (shared.wechatStateWrite ?? Promise.resolve()).then(async () => {
    const next = updater(await readWechatComponentState());
    await writeWechatComponentState(next);
    return next;
  });
  shared.wechatStateWrite = operation.then(() => undefined, () => undefined);
  return operation;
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

  // Keep a revocation even if the first bulk sync is still fetching this app.
  return saveAuthorizer({ authorizerAppId: appId, status: 'unauthorized' });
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
