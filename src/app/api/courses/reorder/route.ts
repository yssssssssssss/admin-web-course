import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabaseServiceClient } from '@/lib/supabase'

type ReorderCourseUpdate = {
  course_id: string
  sort_number: number
}

export async function POST(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const payload = (await request.json().catch(() => ({}))) as {
    updates?: Array<Partial<ReorderCourseUpdate>>
  }

  if (!Array.isArray(payload.updates) || payload.updates.length === 0) {
    return NextResponse.json({ error: '更新列表不能为空' }, { status: 400 })
  }

  const updates: ReorderCourseUpdate[] = payload.updates
    .filter((item): item is Partial<ReorderCourseUpdate> => !!item)
    .map((item) => ({
      course_id: typeof item.course_id === 'string' ? item.course_id.trim() : '',
      sort_number: Number(item.sort_number),
    }))

  if (updates.some((item) => !item.course_id)) {
    return NextResponse.json({ error: '存在无效的课程 ID' }, { status: 400 })
  }

  if (updates.some((item) => !Number.isInteger(item.sort_number) || item.sort_number <= 0)) {
    return NextResponse.json({ error: '排序值必须为正整数' }, { status: 400 })
  }

  const courseIds = updates.map((item) => item.course_id)
  if (new Set(courseIds).size !== courseIds.length) {
    return NextResponse.json({ error: '更新列表中存在重复课程 ID' }, { status: 400 })
  }

  const supabase = getSupabaseServiceClient()
  const { data: ownedCourses, error: ownedError } = await supabase
    .from('courses')
    .select('course_id')
    .eq('user_id', session.userId)
    .in('course_id', courseIds)

  if (ownedError) {
    console.error('校验课程归属失败:', ownedError)
    return NextResponse.json({ error: '校验课程归属失败' }, { status: 500 })
  }

  if ((ownedCourses || []).length !== updates.length) {
    return NextResponse.json({ error: '存在不属于当前用户的课程，无法排序' }, { status: 403 })
  }

  const { error } = await supabase.rpc('reorder_courses_for_user', {
    p_user_id: session.userId,
    p_updates: updates,
  })

  if (error) {
    console.error('批量更新课程排序失败:', error)
    return NextResponse.json({ error: '批量更新课程排序失败', details: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, updated: updates.length })
}
