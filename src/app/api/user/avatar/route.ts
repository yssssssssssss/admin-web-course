import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabaseServiceClient } from '@/lib/supabase'

export async function POST(request: Request) {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 })
    }

    const formData = await request.formData()
    const avatar = formData.get('avatar') as File

    if (!avatar) {
      return NextResponse.json({ error: '请选择头像文件' }, { status: 400 })
    }

    // 检查文件类型
    if (!avatar.type.startsWith('image/')) {
      return NextResponse.json({ error: '请上传图片文件' }, { status: 400 })
    }

    // 检查文件大小（限制为5MB）
    const MAX_SIZE = 5 * 1024 * 1024
    if (avatar.size > MAX_SIZE) {
      return NextResponse.json({ error: '图片大小不能超过5MB' }, { status: 400 })
    }

    // 生成文件名
    const fileExt = avatar.name.split('.').pop() || 'jpg'
    const fileName = `avatar_${user.userId}_${Date.now()}.${fileExt}`
    
    // 在实际环境中，这里应该上传到存储服务
    // 为了演示，我们使用一个模拟的URL
    const avatarUrl = `https://example.com/avatars/${fileName}`
    
    // 更新数据库中的avatar_url
    const supabase = getSupabaseServiceClient()
    const { error } = await supabase
      .from('users')
      .update({ avatar_url: avatarUrl })
      .eq('user_id', user.userId)

    if (error) {
      console.error('更新头像失败:', error)
      return NextResponse.json({ error: '更新头像失败' }, { status: 500 })
    }

    return NextResponse.json({ success: true, avatarUrl })
  } catch (error) {
    console.error('上传头像异常:', error)
    return NextResponse.json({ error: '上传头像异常' }, { status: 500 })
  }
}