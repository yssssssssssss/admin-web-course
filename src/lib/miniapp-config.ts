// 微信小程序配置管理

export interface MiniAppConfig {
    id: string;
    name: string;
    appId: string;
    secret: string;
    apiUrl: string;
}

// 小程序配置列表
export const MINI_APPS: MiniAppConfig[] = [
    {
        id: 'app1',
        name: process.env.MINIAPP_NAME_1 || '可为',
        appId: process.env.WECHAT_APPID_1 || '',
        secret: process.env.WECHAT_SECRET_1 || '',
        apiUrl: process.env.MINIAPP_API_URL_1 || ''
    },
    {
        id: 'app2',
        name: process.env.MINIAPP_NAME_2 || '不晚时尚',
        appId: process.env.WECHAT_APPID_2 || '',
        secret: process.env.WECHAT_SECRET_2 || '',
        apiUrl: process.env.MINIAPP_API_URL_2 || ''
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
    if (!config.appId || !config.secret || !config.apiUrl) {
        console.error(`小程序配置不完整: ${id}`, config);
        return null;
    }

    return normalizedName === config.name ? config : { ...config, name: normalizedName };
}

/**
 * 获取所有已配置的小程序
 */
export function getAvailableMiniApps(): MiniAppConfig[] {
    return MINI_APPS.filter(app => app.appId && app.secret && app.apiUrl);
}

/**
 * 检查小程序是否已配置
 */
export function isMiniAppConfigured(id: string): boolean {
    const config = getMiniAppConfig(id);
    return config !== null;
}

export function getConfiguredMiniApps(): MiniAppConfig[] {
    return MINI_APPS.filter(app => app.appId && app.secret && app.apiUrl);
}

export function hasApiUrlConflict(id: string): boolean {
    const current = MINI_APPS.find(app => app.id === id);
    if (!current?.apiUrl) return false;
    return MINI_APPS.some(app => app.id !== id && app.apiUrl && app.apiUrl === current.apiUrl);
}
