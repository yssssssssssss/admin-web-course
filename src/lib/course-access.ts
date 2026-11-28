import { NextResponse } from 'next/server'
import { getSessionUser } from './server-session'
import { getSupabaseServiceClient } from './supabase'

export const isUuid = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)

export async function courseAccess(id: unknown, byChapter = false) {
  const session = await getSessionUser()
  if (!session) return { error: NextResponse.json({ error: '请先登录' }, { status: 401 }) }
  if (!isUuid(id)) return { error: NextResponse.json({ error: '课程或章节编号无效' }, { status: 400 }) }
  const db = getSupabaseServiceClient()
  const missing = () => NextResponse.json({ error: '课程不存在或无权管理' }, { status: 404 })
  let courseId = id
  if (byChapter) {
    const {data, error} = await db.from('course_chapters').select('course_id').eq('id', id).maybeSingle()
    if (error) throw new Error('读取章节归属失败')
    if (!data) return { error: missing() }
    courseId = data.course_id
  }
  // Older catalog links can contain the row id instead of the course UUID.
  let result = await db.from('courses').select('*').eq('course_id', courseId).maybeSingle()
  if (!result.error && !result.data) result = await db.from('courses').select('*').eq('id', courseId).maybeSingle()
  if (result.error && result.error.code !== '42703') throw new Error('读取课程归属失败')
  const course = result.data
  if (!course || (course.user_id ?? course.owner_id) !== session.userId ||
      (course.app_id && course.app_id !== session.wechatAppId)) return { error: missing() }
  return { courseId: String(course.course_id || course.id), course, session }
}
