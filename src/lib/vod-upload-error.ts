export function describeVodUploadError(error: unknown): string {
  const detail = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const message = typeof detail.message === 'string' ? detail.message : typeof error === 'string' ? error : '';
  if (!/^(CORS blocked or network error|cors error)$/i.test(message.trim())) {
    return message || '请求失败，请重试';
  }

  // SDK 的请求 URL 可能含有对象路径和签名。界面只需要存储域名。
  let host = '';
  if (typeof detail.url === 'string') {
    try {
      const { hostname } = new URL(detail.url);
      if (/\.(tencentcos\.cn|myqcloud\.com)$/i.test(hostname)) host = hostname;
    } catch {
      // 部分版本的 SDK 不提供完整 URL。
    }
  }
  return `浏览器未能连接腾讯云上传服务${host ? `（${host}）` : ''}。请检查网络或代理分流后重试；如果持续失败，请管理员检查存储桶的跨域配置。`;
}
