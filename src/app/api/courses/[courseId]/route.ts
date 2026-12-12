import {courseAccess} from '@/lib/course-access'
import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { getSessionUser } from '@/lib/server-session'

export async function PATCH(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 解析params Promise
  const resolvedParams = await params;
  const url = new URL(request.url)
  const courseId = resolvedParams?.courseId || url.pathname.split('/').pop() || ''
  if (!courseId) {
    return NextResponse.json({ error: '缺少课程ID' }, { status: 400 })
  }

  const rawBody: { onshow?: unknown; is_free?: unknown } | null = await request.json().catch(() => null)

  // 构建更新字段对象
  const updateFields: { onshow?: boolean; is_free?: boolean; is_show?: boolean } = {}

  // 处理 onshow 字段
  const rawOnshow = rawBody?.onshow
  if (typeof rawOnshow !== 'undefined') {
    const onshow = typeof rawOnshow === 'boolean'
      ? rawOnshow
      : typeof rawOnshow === 'string'
        ? ['true', 'TRUE', '1', 'on', 'yes'].includes(rawOnshow)
        : !!rawOnshow
    updateFields.onshow = onshow
  }

  // 处理 is_free 字段
  const rawIsFree = rawBody?.is_free
  if (typeof rawIsFree !== 'undefined') {
    const isFree = typeof rawIsFree === 'boolean'
      ? rawIsFree
      : typeof rawIsFree === 'string'
        ? ['true', 'TRUE', '1', 'on', 'yes'].includes(rawIsFree)
        : !!rawIsFree
    updateFields.is_free = isFree
  }

  // 至少需要一个更新字段
  if (Object.keys(updateFields).length === 0) {
    return NextResponse.json({ error: '缺少更新字段（onshow 或 is_free）' }, { status: 400 })
  }

  const supabase = getSupabaseServiceClient()

  const access = await courseAccess(courseId)
  if (access.error) return access.error
  if (!('onshow' in access.course) && updateFields.onshow !== undefined) {
    updateFields.is_show = updateFields.onshow
    delete updateFields.onshow
  }
  const ownerField = access.course.user_id ? 'user_id' : 'owner_id'
  const {data,error} = await supabase.from('courses').update(updateFields)
    .eq('course_id', access.courseId).eq(ownerField, session.userId).select('*').single()
  if (error) {
    console.error('更新课程状态失败详情:', error)
    return NextResponse.json({
      error: '更新课程状态失败',
      details: error.message,
      code: error.code
    }, { status: 500 })
  }

  return NextResponse.json({ course: data })
}
