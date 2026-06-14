import { NextResponse } from 'next/server'
import { hashPassword } from '@/lib/password'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { type SessionUser, SESSION_COOKIE_NAME, encodeSession } from '@/lib/session'
import { generateJwt, JWT_COOKIE_NAME } from '@/lib/jwt'

export async function POST(request: Request) {
  try {
    // 从请求体中获取用户名和密码
    const { username, password } = await request.json().catch(() => ({ username: '', password: '' }))

    // 验证参数
    if (!username || !password) {
      console.log('登录请求缺少必要参数')
      return NextResponse.json({ error: '用户名和密码不能为空' }, { status: 400 })
    }

    console.log('收到登录请求:', { username })

    // 获取 Supabase 服务客户端，用于执行数据库查询
    const supabase = getSupabaseServiceClient()
    console.log('准备查询用户信息:', { username })

    // 根据用户名查询用户信息
    const { data, error } = await supabase
      .from('users')
      .select('user_id, user_name, user_code, avatar_url, phone')
      .eq('user_name', username)

    if (error) {
      console.error('用户查询错误:', error.message, error.details)
      // 检查是否是API密钥错误
      const isApiKeyError = error.message.includes('API key') || error.message.includes('undefined')
      const errorMessage = isApiKeyError
        ? '数据库连接配置问题，请联系管理员'
        : `查询账号失败: ${error.message}`
      return NextResponse.json({ error: errorMessage }, { status: 500 })
    }

    // 如果返回多条结果，说明数据库中有重复用户名
    if (data && data.length > 1) {
      console.log('发现重复用户名:', username)
      return NextResponse.json({ error: '账号异常：发现多个重名账号，请联系管理员处理' }, { status: 500 })
    }

    const userData = data && data.length > 0 ? data[0] : null
    console.log('用户查询结果:', { data: userData ? '找到用户' : '未找到用户' })

    if (!userData) {
      console.log('未找到用户名对应的用户记录:', username)
      return NextResponse.json({ error: '账号或密码错误' }, { status: 401 })
    }

    // 直接比较明文密码，因为数据库中user_code存储的是明文
    if (password !== userData.user_code) {
      console.log('密码验证失败，用户输入密码与数据库中的不匹配')
      return NextResponse.json({ error: '账号或密码错误' }, { status: 401 })
    }

    console.log('密码验证成功，准备创建会话')

    const session: SessionUser = {
      userId: userData.user_id,
      username: userData.user_name,
      nickname: userData.user_name, // 在新表中，用户昵称就是user_name
      avatarUrl: userData.avatar_url,
      phone: userData.phone
    }

    const token = generateJwt(session);
    const response = NextResponse.json({ user: session, token })

    // 设置JWT cookie
    response.cookies.set(JWT_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    })

    // 同时设置旧的session cookie，以兼容现有的getSessionUser函数
    response.cookies.set(SESSION_COOKIE_NAME, encodeSession(session), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    })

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