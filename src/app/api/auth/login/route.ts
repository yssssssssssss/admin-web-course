import { NextResponse } from 'next/server'
import { hashPassword, isHashedPassword, matchesPassword } from '@/lib/password'
import { randomUUID } from 'node:crypto'
import { MINI_APPS } from '@/lib/miniapp-config'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { type SessionUser, SESSION_COOKIE_NAME } from '@/lib/session'
import { generateJwt, JWT_COOKIE_NAME } from '@/lib/jwt'

export async function POST(request: Request) {
  try {
    const { username, password, appId } = (await request.json().catch(() => null)) ?? {}
    if (typeof username !== 'string' || !username || typeof password !== 'string' || !password) {
      return NextResponse.json({ error: '用户名和密码不能为空' }, { status: 400 })
    }
    if (appId !== undefined && typeof appId !== 'string') {
      return NextResponse.json({ error: '小程序选择无效' }, { status: 400 })
    }

    const supabase = getSupabaseServiceClient()
    const lookup = () => supabase
      .from('users')
      .select('user_id, user_name, user_code, avatar_url, phone, app_id')
      .eq('user_name', username)
      .abortSignal(AbortSignal.timeout(5000))

    // PostgREST 用 status 0 表示请求未收到 HTTP 响应。只重试幂等的账号读取。
    const temporary = (status: number) => [0, 408, 502, 503, 504].includes(status)
    let result = await lookup()
    if (result.error && temporary(result.status)) {
      await new Promise(resolve => setTimeout(resolve, 250))
      result = await lookup()
    }
    const { data, error, status } = result
    if (error) {
      const reference = randomUUID().slice(0, 8)
      // 仅记录故障类别，避免输出包含用户名的查询 URL 或上游响应正文。
      const networkCode = error.details?.match(/\b(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|UND_ERR_[A-Z_]+|TimeoutError|AbortError)\b/)?.[0]
      console.error('查询密码登录账号失败', { reference, status, code: error.code || networkCode || 'UPSTREAM_ERROR' })
      const unavailable = temporary(status)
      const message = unavailable ? '暂时无法连接账号服务，请稍后重新登录' : '查询账号失败，请联系管理员'
      return NextResponse.json({ error: `${message}（查询编号 ${reference}）` }, { status: unavailable ? 503 : 500 })
    }

    // 每次请求都核对密码和归属，客户端的选择仅用于缩小范围。
    const matches = []
    for (const candidate of data ?? []) {
      if (appId !== undefined && (candidate.app_id || '') !== appId) continue
      if (await matchesPassword(password, candidate.user_code)) matches.push(candidate)
    }
    if (!matches.length) {
      return NextResponse.json({ error: '账号或密码错误' }, { status: 401 })
    }

    if (matches.length > 1) {
      const ids = [...new Set<string>(matches.map(user => user.app_id || ''))]
      if (ids.length === 1) {
        return NextResponse.json({ error: '同一小程序下有多个匹配账号，请联系管理员核对账号归属' }, { status: 409 })
      }
      const choices = ids.map(id => ({
        id,
        name: MINI_APPS.find(app => id && app.appId === id)?.name || (id ? `小程序 ${id}` : '未关联小程序的账号'),
      })).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id))
      return NextResponse.json({ requiresAppSelection: true, choices }, {
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    const userData = matches[0]
    if (process.env.MIGRATE_LOGIN_PASSWORDS === 'true' && !isHashedPassword(userData.user_code)) {
      // Only enable after every credential consumer can read the new format.
      const { data: migrated, error } = await supabase.rpc('upgrade_admin_password', {
        p_user: userData.user_id, p_current: password, p_hash: await hashPassword(password),
      })
      if (error || !migrated) return NextResponse.json({ error: '账号凭据已变化，请重试登录' }, { status: 409 })
    }
    const app = userData.app_id ? MINI_APPS.find(item => item.appId === userData.app_id) : undefined
    const session: SessionUser = {
      userId: userData.user_id,
      username: userData.user_name,
      nickname: userData.user_name, // 在新表中，用户昵称就是user_name
      avatarUrl: userData.avatar_url,
      phone: userData.phone,
      ...(userData.app_id ? { wechatAppId: userData.app_id } : {}),
      ...(app ? { miniAppId: app.id, miniAppName: app.name } : {}),
    }

    const token = generateJwt(session);
    const response = NextResponse.json({ user: session, token })

    // 设置JWT cookie
    response.cookies.set(JWT_COOKIE_NAME, token, {
      httpOnly: true,
      secure: new URL(request.url).protocol === 'https:',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    })

    response.cookies.delete(SESSION_COOKIE_NAME);

    return response
  } catch (error) {
    console.error('登录过程中发生错误:', error)
    // 提供更具体的错误信息
    const errorMessage = error instanceof Error ? error.message : '未知错误'
    // 避免在响应中暴露敏感信息
    const userFriendlyMessage = errorMessage.includes('API key')
      ? '数据库连接配置问题，请联系管理员'
      : '登录过程中发生错误'

    return NextResponse.json({
      error: userFriendlyMessage,
      code: 'LOGIN_ERROR'
    }, { status: 500 })
  }
}