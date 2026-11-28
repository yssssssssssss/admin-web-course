// 微信小程序配置管理

export interface MiniAppConfig {
    id: string;
    name: string;
    appId: string;
    secret: string;
    apiUrl: string;
    scanLoginApiUrl: string;
}

const TEST_REMOTE_BASE = 'https://test.ysssss.online:4002';
const LEGACY_SCAN_LOGIN_BASE = 'https://ootd.ysssss.online:4002';

function normalizeUrl(url: string): string {
    return url.trim().replace(/\/$/, '');
}

function resolveScanLoginApiUrl(id: string, apiUrl: string, envValue?: string): string {
    const explicit = normalizeUrl(envValue || '');
    if (explicit) return explicit;

    const normalizedApiUrl = normalizeUrl(apiUrl);
    if (!normalizedApiUrl) return '';

    // 兼容当前线上“可为”小程序仍走旧扫码域名的发布状态。
    if (id === 'app1' && normalizedApiUrl === TEST_REMOTE_BASE) {
        return LEGACY_SCAN_LOGIN_BASE;
    }

    return normalizedApiUrl;
}

// 小程序配置列表
export const MINI_APPS: MiniAppConfig[] = [
    {
        id: 'app1',
        name: process.env.MINIAPP_NAME_1 || '可为',
        appId: process.env.WECHAT_APPID_1 || '',
        secret: process.env.WECHAT_SECRET_1 || '',
        apiUrl: process.env.MINIAPP_API_URL_1 || '',
        scanLoginApiUrl: resolveScanLoginApiUrl('app1', process.env.MINIAPP_API_URL_1 || '', process.env.MINIAPP_SCAN_LOGIN_API_URL_1)
    },
    {
        id: 'app2',
        name: process.env.MINIAPP_NAME_2 || '不晚时尚',
        appId: process.env.WECHAT_APPID_2 || '',
        secret: process.env.WECHAT_SECRET_2 || '',
        apiUrl: process.env.MINIAPP_API_URL_2 || '',
        scanLoginApiUrl: resolveScanLoginApiUrl('app2', process.env.MINIAPP_API_URL_2 || '', process.env.MINIAPP_SCAN_LOGIN_API_URL_2)
    },
    {
        id: 'app3',
        name: process.env.MINIAPP_NAME_3 || '新小程序',
        appId: process.env.WECHAT_APPID_3 || '',
        secret: process.env.WECHAT_SECRET_3 || '',
        apiUrl: process.env.MINIAPP_API_URL_3 || '',
        scanLoginApiUrl: resolveScanLoginApiUrl('app3', process.env.MINIAPP_API_URL_3 || '', process.env.MINIAPP_SCAN_LOGIN_API_URL_3)
    },
    {
        id: 'app4',
        name: process.env.MINIAPP_NAME_4 || '小圆子形象美学',
        appId: process.env.WECHAT_APPID_4 || 'wxa158d247e43d1426',
        secret: process.env.WECHAT_SECRET_4 || '',
        apiUrl: process.env.MINIAPP_API_URL_4 || 'https://test.ysssss.online:4002',
        scanLoginApiUrl: resolveScanLoginApiUrl(
            'app4',
            process.env.MINIAPP_API_URL_4 || 'https://test.ysssss.online:4002',
            process.env.MINIAPP_SCAN_LOGIN_API_URL_4
        )
    },
    {
        id: 'app5',
        name: process.env.MINIAPP_NAME_5 || 'BQI',
        appId: process.env.WECHAT_APPID_5 || '',
        secret: process.env.WECHAT_SECRET_5 || '',
        apiUrl: process.env.MINIAPP_API_URL_5 || '',
        scanLoginApiUrl: resolveScanLoginApiUrl('app5', process.env.MINIAPP_API_URL_5 || '', process.env.MINIAPP_SCAN_LOGIN_API_URL_5)
    }
];

/**
 * 根据 ID 获取小程序配置
 */
export function getMiniAppConfig(id: string): MiniAppConfig | null {
    const config = MINI_APPS.find(app => app.id === id);
    if (!config) {
        console.error(`未找到小程序配置: ${id}`);
        return null;
    }

    const normalizedName =
        config.id === 'app1' && (config.name === 'OOTD美商学员' || config.name === 'OOTD美商学院')
            ? '可为'
            : config.name;

    // 验证配置完整性
    if (!config.appId || !config.secret || !config.apiUrl || !config.scanLoginApiUrl) {
        console.error(`小程序配置不完整: ${id}`, config.id);
        return null;
    }

    return normalizedName === config.name ? config : { ...config, name: normalizedName };
}

/**
 * 获取所有已配置的小程序
 */
export function getAvailableMiniApps(): MiniAppConfig[] {
    return MINI_APPS.filter(app => app.appId && app.secret && app.apiUrl && app.scanLoginApiUrl);
}

/**
 * 检查小程序是否已配置
 */
export function isMiniAppConfigured(id: string): boolean {
    const config = getMiniAppConfig(id);
    return config !== null;
}

export function getConfiguredMiniApps(): MiniAppConfig[] {
    return MINI_APPS.filter(app => app.appId && app.secret && app.apiUrl && app.scanLoginApiUrl);
}

export function hasScanLoginApiUrlConflict(id: string): boolean {
    const current = MINI_APPS.find(app => app.id === id);
    if (!current?.scanLoginApiUrl) return false;
    return MINI_APPS.some(
        app => app.id !== id && app.scanLoginApiUrl && normalizeUrl(app.scanLoginApiUrl) === normalizeUrl(current.scanLoginApiUrl)
    );
}
