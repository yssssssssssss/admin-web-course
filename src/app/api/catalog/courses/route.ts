import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabaseServiceClient } from '@/lib/supabase'

export async function GET() {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('courses_meta')
    .select('*')
    .eq('owner_id', session.userId)
    .order('created_at', { ascending: false })
  if (error) {
    return NextResponse.json({ error: '查询课程失败' }, { status: 500 })
  }
  return NextResponse.json({ courses: data ?? [] })
}

export async function POST(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const body = (await request.json().catch(() => ({}))) as {
    title?: string
    description?: string
    coverImage?: string
    category?: string
    spaceId?: string
  }
  if (!body.title) {
    return NextResponse.json({ error: '缺少标题' }, { status: 400 })
  }
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('courses_meta')
    .insert({
      owner_id: session.userId,
      title: body.title,
      description: body.description ?? '',
      cover_image: body.coverImage ?? '',
      category: body.category ?? 'default',
      space_id: body.spaceId ?? null,
    })
    .select('*')
    .single()
  if (error) {
    return NextResponse.json({ error: '创建课程失败' }, { status: 500 })
  }
  return NextResponse.json({ course: data })
}