import type { NextConfig } from "next";

/**
 * Next.js配置文件
 * 
 * 此配置确保Next.js能正确识别项目结构
 * 特别是在不同环境下的构建过程中
 */

// 获取COS配置（兼容 TENCENT_ 前缀和直接前缀）
const bucket = (process.env.TENCENT_COS_BUCKET || process.env.COS_BUCKET || '').trim();
const region = (process.env.TENCENT_COS_REGION || process.env.COS_REGION || '').trim();

// 显式添加已知的COS域名
const allowedHostnames: string[] = [
  '2.z.wiki', // 用户头像域名
  'classroom-1312406422.cos.ap-guangzhou.myqcloud.com', // 针对性的具体域名
  '*.cos.ap-guangzhou.myqcloud.com', // 腾讯云广州地域通配符
  '*.myqcloud.com', // 基础通配符
].filter((hostname): hostname is string => hostname !== undefined);

const nextConfig: NextConfig = {
  // 性能优化配置
  reactStrictMode: true,

  // 启用静态生成和增量静态再生
  staticPageGenerationTimeout: 60,

  // 图片优化配置
  images: {
    domains: [], // 添加图片域名
    formats: ['image/avif', 'image/webp'], // 启用现代图片格式
    minimumCacheTTL: 60, // 图片缓存时间
    remotePatterns: allowedHostnames.map(hostname => ({
      protocol: 'https',
      hostname,
      pathname: '/**'
    })),
  },

  // 输出优化配置
  output: 'standalone',
  outputFileTracingIncludes: {
    '/api/uploads/cos': [
      './node_modules/cos-nodejs-sdk-v5/**/*',
      './node_modules/fast-xml-parser/**/*',
      './node_modules/mime-types/**/*',
      './node_modules/request/**/*',
      './node_modules/conf/**/*',
    ],
  },

  // 压缩配置
  compress: true,

  // 编译优化
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production', // 生产环境移除console
  },
};

export default nextConfig;
