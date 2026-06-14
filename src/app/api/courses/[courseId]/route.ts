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

  const rawBody = (await request.json().catch(() => ({}))) as any

  // 构建更新字段对象
  const updateFields: Record<string, any> = {}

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

  // 首选通过 id 更新
  let { data, error } = await supabase
    .from('courses')
    .update(updateFields)
    .eq('id', courseId)
    .select('*')
    .maybeSingle()

  // 如果 onshow 字段不存在且正在更新 onshow，回退为 is_show 字段
  if ((error || !data) && updateFields.onshow !== undefined) {
    const fallbackFields: Record<string, any> = { is_show: updateFields.onshow }
    if (updateFields.is_free !== undefined) fallbackFields.is_free = updateFields.is_free
    const r2 = await supabase
      .from('courses')
      .update(fallbackFields)
      .eq('id', courseId)
      .select('*')
      .maybeSingle()
    data = r2.data
    error = r2.error
  }

  // 如果通过 id 无法更新，尝试使用 course_id 作为匹配列
  if ((error || !data)) {
    // 1. 先检查是否存在 course_id 为 courseId 的记录
    const checkResult = await supabase
      .from('courses')
      .select('id, course_id')
      .eq('course_id', courseId)
      .maybeSingle();

    // 2. 如果存在记录且 id 为空，将 course_id 的值赋值给 id
    if (checkResult.data && !checkResult.data.id) {
      await supabase
        .from('courses')
        .update({ id: checkResult.data.course_id })
        .eq('course_id', courseId);
    }

    // 3. 然后再次尝试更新
    const r3 = await supabase
      .from('courses')
      .update(updateFields)
      .eq('course_id', courseId)
      .select('*')
      .maybeSingle();
    data = r3.data;
    error = r3.error;
  }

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
