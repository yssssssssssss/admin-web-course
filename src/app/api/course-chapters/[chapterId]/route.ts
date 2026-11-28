import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabaseServiceClient } from '@/lib/supabase'

export async function PATCH(request: Request, { params }: { params: Promise<{ chapterId: string }> }) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const resolvedParams = await params
  const chapterId = resolvedParams.chapterId
  if (!chapterId) {
    return NextResponse.json({ error: '缺少章节ID' }, { status: 400 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    title?: string
    description?: string
    cover_image_url?: string | null
    transcoding_task_id?: string
    transcoding_status?: string
    video_url?: string | null
    chapter_group?: string
    chapter_number?: number
    category_id?: string
    chapters_category?: string
  }

  const supabase = getSupabaseServiceClient()
  
  // 只更新表中存在的字段
  const updateData: any = {
    title: body.title,
    description: body.description,
    cover_image_url: body.cover_image_url,
    video_url: body.video_url,
    ...(body.video_url && body.transcoding_status === 'PROCESSING' && body.transcoding_task_id ? {
      transcoding_task_id: body.transcoding_task_id,
      transcoding_status: 'PROCESSING',
      transcoding_error: null,
    } : {}),
    chapter_group: body.chapter_group,
    chapter_number: body.chapter_number,
    category_id: body.category_id
  };
  
  // 移除undefined值，避免更新null值
  Object.keys(updateData).forEach(key => {
    if (updateData[key] === undefined) {
      delete updateData[key];
    }
  });
  
  const { data, error } = await supabase
    .from('course_chapters')
    .update(updateData)
    .eq('id', chapterId)
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ error: '更新章节失败' }, { status: 500 })
  }

  return NextResponse.json({ chapter: data })
}

// GET方法：获取章节详细信息
export async function GET(request: Request, { params }: { params: Promise<{ chapterId: string }> }) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const resolvedParams = await params
  const chapterId = resolvedParams.chapterId
  if (!chapterId) {
    return NextResponse.json({ error: '缺少章节ID' }, { status: 400 })
  }

  const supabase = getSupabaseServiceClient()
  
  const { data, error } = await supabase
    .from('course_chapters')
    .select('*')
    .eq('id', chapterId)
    .single()

  if (error) {
    return NextResponse.json({ error: '获取章节失败' }, { status: 500 })
  }

  return NextResponse.json({ chapter: data })
}
