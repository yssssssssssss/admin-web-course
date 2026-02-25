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
  const rawOnshow = rawBody?.onshow
  const onshow = typeof rawOnshow === 'boolean'
    ? rawOnshow
    : typeof rawOnshow === 'string'
      ? ['true', 'TRUE', '1', 'on', 'yes'].includes(rawOnshow)
      : !!rawOnshow
  if (typeof rawOnshow === 'undefined') {
    return NextResponse.json({ error: '缺少或非法的 onshow 值' }, { status: 400 })
  }

  const supabase = getSupabaseServiceClient()

  // 首选更新 onshow 字段
  let { data, error } = await supabase
    .from('courses')
    .update({ onshow })
    .eq('id', courseId)
    .select('*')
    .maybeSingle()

  // 如果 onshow 字段不存在，回退为 is_show 字段
  if (error || !data) {
    const r2 = await supabase
      .from('courses')
      .update({ is_show: onshow })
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
    
    // 3. 然后再次尝试更新上架状态
    const r3 = await supabase
      .from('courses')
      .update({ onshow })
      .eq('course_id', courseId)
      .select('*')
      .maybeSingle();
    data = r3.data;
    error = r3.error;
  }

  if (error) {
    return NextResponse.json({ error: '更新课程上架状态失败' }, { status: 500 })
  }

  return NextResponse.json({ course: data })
}
