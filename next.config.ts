import type { NextConfig } from "next";

/**
 * Next.js配置文件
 * 
 * 此配置确保Next.js能正确识别项目结构
 * 特别是在不同环境下的构建过程中
 */

// Publish only the public origin used by the image loader, never COS credentials.
const bucket = process.env.TENCENT_COS_BUCKET || process.env.COS_BUCKET;
const region = process.env.TENCENT_COS_REGION || process.env.COS_REGION;
const imageHost = bucket && region && /^[a-z0-9-]+-\d+$/.test(bucket) && /^[a-z0-9-]+$/.test(region)
  ? `${bucket}.cos.${region}.myqcloud.com` : '';


const allowedHostnames: string[] = [
  imageHost,
  '2.z.wiki', // 用户头像域名
  'classroom-1312406422.cos.ap-guangzhou.myqcloud.com', // 针对性的具体域名
  '*.cos.ap-guangzhou.myqcloud.com', // 腾讯云广州地域通配符
  '*.myqcloud.com', // 基础通配符
].filter((hostname): hostname is string => !!hostname);

const nextConfig: NextConfig = {
  // 性能优化配置
  reactStrictMode: true,
  env: { NEXT_PUBLIC_COS_IMAGE_HOST: imageHost },

  turbopack: {
    root: process.cwd(),
  },

  // 启用静态生成和增量静态再生
  staticPageGenerationTimeout: 60,

  // 图片优化配置
  images: {
    imageSizes: [32, 48, 64, 80, 96, 128, 160, 192, 256, 320, 384, 480],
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
