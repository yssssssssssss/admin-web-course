import { NextResponse } from 'next/server'
import { SESSION_COOKIE_NAME } from '@/lib/session'
import { JWT_COOKIE_NAME } from '@/lib/jwt'

export async function POST(request: Request) {
  // 优先使用环境变量配置的基础URL
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
  
  let loginUrl: string
  
  if (baseUrl) {
    // 使用环境变量配置的完整URL
    loginUrl = new URL('/login', baseUrl).href
  } else {
    // 回退方案：使用请求头构建URL
    const host = request.headers.get('host') || 'localhost:3000'
    const protocol = request.headers.get('x-forwarded-proto') || (request.url.startsWith('https') ? 'https' : 'http')
    loginUrl = `${protocol}://${host}/login`
  }
  
  const response = NextResponse.redirect(loginUrl)
  
  // 清除JWT cookie
  response.cookies.set(JWT_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    expires: new Date(0),
  })
  
  // 同时清除旧的session cookie
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    expires: new Date(0),
  })
  
  return response
}

export async function GET(request: Request) {
  return POST(request)
}
