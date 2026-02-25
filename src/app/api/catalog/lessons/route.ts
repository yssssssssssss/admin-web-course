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
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('course_lessons')
    .select('*')
    .eq('course_id', courseId)
    .order('created_at', { ascending: false })
  if (error) {
    return NextResponse.json({ error: '查询课件失败' }, { status: 500 })
  }
  return NextResponse.json({ lessons: data ?? [] })
}

export async function POST(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const body = (await request.json().catch(() => ({}))) as {
    courseId?: string
    chapterId?: string | null
    title?: string
    description?: string
    coverImage?: string
    videoUrl?: string
    duration?: number
    vodFileId?: string
  }
  if (!body.courseId || !body.title) {
    return NextResponse.json({ error: '缺少 courseId 或 title' }, { status: 400 })
  }
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('course_lessons')
    .insert({
      course_id: body.courseId,
      chapter_id: body.chapterId ?? null,
      title: body.title,
      description: body.description ?? '',
      cover_image: body.coverImage ?? '',
      video_url: body.videoUrl ?? '',
      duration: body.duration ?? 0,
      vod_file_id: body.vodFileId ?? null,
      transcode_status: body.vodFileId ? 'processing' : null,
    })
    .select('*')
    .single()
  if (error) {
    return NextResponse.json({ error: '创建课件失败' }, { status: 500 })
  }
  return NextResponse.json({ lesson: data })
}

export async function PUT(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const body = (await request.json().catch(() => ({}))) as {
    id?: string
    title?: string
    description?: string
    coverImage?: string
    chapterId?: string | null
    videoUrl?: string
    duration?: number
  }
  if (!body.id) {
    return NextResponse.json({ error: '缺少 id' }, { status: 400 })
  }
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('course_lessons')
    .update({
      title: body.title,
      description: body.description,
      cover_image: body.coverImage,
      chapter_id: body.chapterId ?? null,
      video_url: body.videoUrl,
      duration: body.duration,
    })
    .eq('id', body.id)
    .select('*')
    .single()
  if (error) {
    return NextResponse.json({ error: '更新课件失败' }, { status: 500 })
  }
  return NextResponse.json({ lesson: data })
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
  const { error } = await supabase.from('course_lessons').delete().eq('id', id)
  if (error) {
    return NextResponse.json({ error: '删除课件失败' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}