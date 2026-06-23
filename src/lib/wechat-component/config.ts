export interface WechatComponentConfig {
  appId: string;
  appSecret: string;
  token: string;
  encodingAesKey: string;
  callbackBaseUrl: string;
}

const readEnv = (name: string) => String(process.env[name] || '').trim();

export function getWechatComponentConfig(): WechatComponentConfig {
  return {
    appId: readEnv('WECHAT_COMPONENT_APPID'),
    appSecret: readEnv('WECHAT_COMPONENT_APPSECRET'),
    token: readEnv('WECHAT_COMPONENT_TOKEN'),
    encodingAesKey: readEnv('WECHAT_COMPONENT_ENCODING_AES_KEY'),
    callbackBaseUrl: readEnv('WECHAT_COMPONENT_CALLBACK_BASE_URL') || readEnv('NEXT_PUBLIC_BASE_URL'),
  };
}

export function getWechatComponentConfigStatus() {
  const config = getWechatComponentConfig();
  return {
    hasAppId: Boolean(config.appId),
    hasAppSecret: Boolean(config.appSecret),
    hasToken: Boolean(config.token),
    hasEncodingAesKey: config.encodingAesKey.length === 43,
    hasCallbackBaseUrl: Boolean(config.callbackBaseUrl),
  };
}

export function assertWechatComponentConfig(): WechatComponentConfig {
  const config = getWechatComponentConfig();
  const missing: string[] = [];

  if (!config.appId) missing.push('WECHAT_COMPONENT_APPID');
  if (!config.appSecret) missing.push('WECHAT_COMPONENT_APPSECRET');
  if (!config.token) missing.push('WECHAT_COMPONENT_TOKEN');
  if (!config.encodingAesKey) missing.push('WECHAT_COMPONENT_ENCODING_AES_KEY');
  if (!config.callbackBaseUrl) missing.push('WECHAT_COMPONENT_CALLBACK_BASE_URL');
  if (config.encodingAesKey && config.encodingAesKey.length !== 43) {
    missing.push('WECHAT_COMPONENT_ENCODING_AES_KEY(必须是43位)');
  }

  if (missing.length > 0) {
    throw new Error(`微信第三方平台配置缺失: ${missing.join(', ')}`);
  }

  return config;
}
