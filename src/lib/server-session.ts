// 服务器端会话操作函数 - 仅在Server Components和API路由中使用
import { cookies } from 'next/headers'
import { SESSION_COOKIE_NAME, SessionUser, decodeSession, encodeSession } from './session'
import { verifyJwt, JWT_COOKIE_NAME } from './jwt'

// 重新导出会话常量，供API路由使用
export { SESSION_COOKIE_NAME }

/**
 * 获取当前会话用户信息
 * 注意：此函数只能在Server Components和API路由中使用
 */
export const getSessionUser = async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies()
  
  // 1. 首先尝试从旧的session cookie获取会话
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)
  if (sessionCookie?.value) {
    const session = decodeSession(sessionCookie.value)
    if (session) {
      return session
    }
  }
  
  // 2. 如果旧的session cookie无效，尝试从JWT cookie获取会话
  const jwtCookie = cookieStore.get(JWT_COOKIE_NAME)
  if (jwtCookie?.value) {
    const { valid, user } = verifyJwt(jwtCookie.value)
    if (valid && user) {
      return user
    }
  }
  
  // 3. 所有认证方式都失败，返回null
  return null
}

/**
 * 设置会话Cookie
 * 注意：此函数只能在Server Components和API路由中使用
 */
export const setSessionCookie = async (value: SessionUser, maxAgeSeconds = 60 * 60 * 12) => {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE_NAME, encodeSession(value), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  })
}

/**
 * 清除会话Cookie
 * 注意：此函数只能在Server Components和API路由中使用
 */
export const clearSessionCookie = async () => {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE_NAME)
}