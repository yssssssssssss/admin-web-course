import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabaseServiceClient } from '@/lib/supabase'

type CreateVideoPayload = {
  title: string
  description?: string
  coverImage?: string
  category?: string
  videoUrl: string
  duration?: number
  vodFileId?: string
  transcodeStatus?: string
  className?: string
  chapterName?: string
  chapterNumber?: number
}

async function getNextCourseSortNumber(supabase: ReturnType<typeof getSupabaseServiceClient>, userId: string) {
  const { data, error } = await supabase
    .from('courses')
    .select('sort_number')
    .eq('user_id', userId)
    .order('sort_number', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    console.error('查询课程最大排序值失败:', error)
    return 1
  }

  return (data?.sort_number || 0) + 1
}

export async function POST(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = (await request.json().catch(() => ({}))) as Partial<CreateVideoPayload>
  if (!body.title) {
    return NextResponse.json({ error: '请填写标题' }, { status: 400 })
  }

  const supabase = getSupabaseServiceClient()
  const nextSortNumber = await getNextCourseSortNumber(supabase, session.userId)
  // 首次尝试：仅插入核心字段，避免因表结构差异报错
  let { data, error } = await supabase
    .from('courses')
    .insert({
      title: body.title,
      description: body.description ?? '',
      cover_image: body.coverImage ?? '',
      created_at: new Date().toISOString(),
      user_id: session.userId,
      sort_number: nextSortNumber,
    })
    .select('*')
    .single()

  if (error) {
    const r1 = await supabase
      .from('courses')
      .insert({
        title: body.title,
        description: body.description ?? '',
        cover_image: body.coverImage ?? '',
        created_at: new Date().toISOString(),
        user_id: session.userId,
        sort_number: nextSortNumber,
      })
      .select('*')
      .single()
    data = r1.data
    error = r1.error
  }

  if (error) {
    // 回退2：如果 user_id 不存在，改写为 owner_id
    const r2 = await supabase
      .from('courses')
      .insert({
        title: body.title,
        description: body.description ?? '',
        cover_image: body.coverImage ?? '',
        created_at: new Date().toISOString(),
        owner_id: session.userId,
        sort_number: nextSortNumber,
      })
      .select('*')
      .single()
    data = r2.data
    error = r2.error
  }


  if (error) {
    console.error(error)
    return NextResponse.json({ error: '保存课程失败', details: error?.message || String(error) }, { status: 500 })
  }

  return NextResponse.json({ course: data })
}

export async function GET(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  
  const url = new URL(request.url)
  const ownerId = url.searchParams.get('owner_id')
  const userIdParam = url.searchParams.get('user_id')
  
  const supabase = getSupabaseServiceClient()
  let query = supabase.from('courses').select('*')
  
  // 如果提供了owner_id，则按此筛选
  if (ownerId) {
    query = query.eq('user_id', ownerId)
  }
  if (userIdParam) {
    query = query.eq('user_id', userIdParam)
  }
  
  let { data, error } = await query
  if (error) {
    let q2 = supabase.from('courses').select('*')
    if (ownerId) q2 = q2.eq('owner_id', ownerId)
    if (userIdParam) q2 = q2.eq('owner_id', userIdParam)
    const r2 = await q2
    data = r2.data
    error = r2.error
  }
  
  if (error) {
    console.error(error)
    return NextResponse.json({ error: '查询课程失败' }, { status: 500 })
  }
  
  // 返回数据格式适配前端，前端期望直接返回数组
  return NextResponse.json(data ?? [])
}

export async function PUT(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  
  // 从URL路径中提取id
  const url = new URL(request.url)
  const pathParts = url.pathname.split('/')
  const id = pathParts[pathParts.length - 1]
  
  if (!id) {
    return NextResponse.json({ error: '缺少 id' }, { status: 400 })
  }
  
  const body = (await request.json().catch(() => ({}))) as {
    title?: string
    description?: string
  coverImage?: string
  }
  
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('courses')
    .update({
      title: body.title,
      description: body.description ?? '',
      cover_image: body.coverImage ?? ''
      // 移除不存在的updated_at字段
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) {
    console.error(error)
    return NextResponse.json({ error: '更新课程失败' }, { status: 500 })
  }
  return NextResponse.json({ course: data })
}

export async function DELETE(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const url = new URL(request.url)
  const id = url.searchParams.get('id') || ''
  if (!id) {
    return NextResponse.json({ error: '缺少 id' }, { status: 400 })
  }
  const supabase = getSupabaseServiceClient()
  const { error } = await supabase.from('courses').delete().eq('course_id', id)
  if (error) {
    console.error(error)
    return NextResponse.json({ error: '删除课程失败' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
