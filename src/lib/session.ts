// 客户端可用的会话相关类型和工具函数
export const SESSION_COOKIE_NAME = 'admin_session'

export type SessionUser = {
  userId: string
  username: string
  nickname?: string // 对应新表中的user_name
  avatarUrl?: string
  phone?: string
  miniAppId?: string
  miniAppName?: string
  wechatAppId?: string
}

export const encodeSession = (payload: SessionUser) => Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')

export const decodeSession = (value: string): SessionUser | null => {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as SessionUser
  } catch (error) {
    console.error('Failed to decode session', error)
    return null
  }
}

// 注意：以下函数需要在服务器端使用，应该从server-session.ts导入
// 这里只保留类型定义
export type {
  getSessionUser,
  setSessionCookie,
  clearSessionCookie
} from './server-session'
