import { NextResponse } from 'next/server'

export async function GET() {
  // 直接检查环境变量，因为这是服务器端API路由
  if (!process.env.TENCENT_SECRET_ID || !process.env.TENCENT_SECRET_KEY) {
    return NextResponse.json({ error: '腾讯云凭据未配置' }, { status: 400 })
  }
  
  // 在服务器端使用原始的签名生成逻辑
  const currentTime = Math.floor(Date.now() / 1000)
  const expireTime = currentTime + 60 * 60
  const random = Math.floor(Math.random() * 1000000)
  const params: string[] = [
    `secretId=${process.env.TENCENT_SECRET_ID}`,
    `currentTimeStamp=${currentTime}`,
    `expireTime=${expireTime}`,
    `random=${random}`,
  ]
  
  params.push(`procedure=${encodeURIComponent(process.env.TENCENT_PROCEDURE_NAME || 'transcodeMP4')}`)
  if (process.env.TENCENT_SUB_APP_ID) {
    params.push(`vodSubAppId=${encodeURIComponent(process.env.TENCENT_SUB_APP_ID)}`)
  }
  
  const plainText = params.join('&')
  
  // 使用Node.js内置crypto模块
  const crypto = require('crypto')
  const hmac = crypto.createHmac('sha1', process.env.TENCENT_SECRET_KEY)
  const signature = Buffer.concat([hmac.update(Buffer.from(plainText)).digest(), Buffer.from(plainText)]).toString('base64')
  
  return NextResponse.json({ signature })
}