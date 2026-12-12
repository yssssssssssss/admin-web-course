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

/** Client display scope only. All ownership checks stay on the server. */
export function dashboardIdentity(user: SessionUser) {
  return { userId: user.userId, miniAppId: user.miniAppId ?? '', wechatAppId: user.wechatAppId ?? '' };
}

export type DashboardIdentity = ReturnType<typeof dashboardIdentity>;
