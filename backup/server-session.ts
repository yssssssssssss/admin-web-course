// 服务器端会话操作函数 - 仅在Server Components和API路由中使用
import { cookies } from 'next/headers'
import { SESSION_COOKIE_NAME, SessionUser, decodeSession, encodeSession } from './session'

// 重新导出会话常量，供API路由使用
export { SESSION_COOKIE_NAME }

/**
 * 获取当前会话用户信息
 * 注意：此函数只能在Server Components和API路由中使用
 */
export const getSessionUser = async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)
  if (!sessionCookie?.value) return null
  return decodeSession(sessionCookie.value)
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