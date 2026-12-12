import { courseAccess } from '@/lib/course-access'
import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabaseServiceClient } from '@/lib/supabase'

export async function GET(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const url = new URL(request.url)
  const courseId = url.searchParams.get('courseId') || ''
  if (!courseId) {
    return NextResponse.json({ error: '缺少 courseId' }, { status: 400 })
  }
  const access = await courseAccess(courseId)
  if (access.error) return access.error
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('course_chapters')
    .select('*')
    .eq('course_id', courseId)
    .order('chapter_number', { ascending: true })
  if (error) {
    return NextResponse.json({ error: '查询章节失败' }, { status: 500 })
  }
  return NextResponse.json({ chapters: data ?? [] })
}

export async function POST(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const body = (await request.json().catch(() => ({}))) as {
    courseId?: string
    title?: string
    orderIndex?: number
  }
  if (!body.courseId || !body.title) {
    return NextResponse.json({ error: '缺少 courseId 或 title' }, { status: 400 })
  }
  const access = await courseAccess(body.courseId)
  if (access.error) return access.error
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('course_chapters')
    .insert({ course_id: body.courseId, title: body.title, chapter_number: body.orderIndex ?? null })
    .select('*')
    .single()
  if (error) {
    return NextResponse.json({ error: '创建章节失败' }, { status: 500 })
  }
  return NextResponse.json({ chapter: data })
}

export async function PUT(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const body = (await request.json().catch(() => ({}))) as {
    id?: string
    title?: string
    orderIndex?: number | null
    category_id?: string | null
  }
  if (!body.id) {
    return NextResponse.json({ error: '缺少 id' }, { status: 400 })
  }
  const access = await courseAccess(body.id, true)
  if (access.error) return access.error
  const supabase = getSupabaseServiceClient()
  // 构建更新数据，只包含提供的字段
  const updateData: { title?: string; chapter_number?: number | null; category_id?: string | null } = {}
  if (body.title !== undefined) updateData.title = body.title
  if (body.orderIndex !== undefined) updateData.chapter_number = body.orderIndex
  if (body.category_id !== undefined) updateData.category_id = body.category_id
  
  const { data, error } = await supabase
    .from('course_chapters')
    .update(updateData)
    .eq('id', body.id).eq('course_id', access.courseId)
    .select(`
      id, course_id, title, created_at, description, cover_image_url, video_url, class_name, 
      chapter_number, category_id,
      chapters_category:chapters_category!inner (
        chapters_category, chapters_sort
      )
    `)
    .single()
  if (error) {
    return NextResponse.json({ error: '更新章节失败' }, { status: 500 })
  }
  return NextResponse.json({ chapter: data })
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
  const access = await courseAccess(id, true)
  if (access.error) return access.error
  const supabase = getSupabaseServiceClient()
  const { error } = await supabase.from('course_chapters').delete().eq('id', id).eq('course_id', access.courseId)
  if (error) {
    return NextResponse.json({ error: '删除章节失败' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}