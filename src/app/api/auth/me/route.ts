import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabasePublicClient } from '@/lib/supabase'

import { dashboardIdentity } from '@/lib/session'

export async function GET(request: Request) {
  const user = await getSessionUser()
  
  if (!user) {
    return NextResponse.json({ error: '未登录' }, { status: 401 })
  }
  
  if (new URL(request.url).searchParams.get('scope') === '1') {
    return NextResponse.json(dashboardIdentity(user), { headers: { 'Cache-Control': 'private, no-store' } })
  }

  // 如果会话中没有头像信息，尝试从数据库获取
  if (!user.avatarUrl && user.userId) {
    try {
      const supabase = getSupabasePublicClient();
      const { data: userData } = await supabase
        .from('users')
        .select('avatar_url, user_name, phone')
        .eq('user_id', user.userId)
        .maybeSingle();
      
      // 如果找到用户信息，返回完整的用户信息
      if (userData) {
        return NextResponse.json({
          ...user,
          avatarUrl: userData.avatar_url,
          avatar_url: userData.avatar_url, // 兼容两种命名方式
          nickname: userData.user_name,
          phone: userData.phone
        })
      }
    } catch (error) {
      console.error('获取用户信息失败:', error)
    }
  }
  
  return NextResponse.json({
    ...user,
    avatar_url: user.avatarUrl // 添加兼容字段，确保前端能正确获取
  })
}