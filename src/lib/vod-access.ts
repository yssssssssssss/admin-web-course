import { NextResponse } from 'next/server'
import { courseAccess, isUuid } from './course-access'
import { getSessionUser } from './server-session'
import { getSupabaseServiceClient } from './supabase'
import { describeVodMedia } from './tencent-transcode-task'

export async function mediaAccess(fileId: unknown, uploadId?: unknown) {
  const session = await getSessionUser()
  if (!session) return { error: NextResponse.json({ error: '请先登录' }, { status: 401 }) }
  const denied = () => NextResponse.json({error: '视频不存在或无权访问'}, {status: 404})
  if (typeof fileId !== 'string' || !/^\d{1,32}$/.test(fileId)) return {error: denied()}
  const db = getSupabaseServiceClient()
  if (isUuid(uploadId)) {
    const {data: record, error} = await db.from('vod_uploads').select('*')
      .eq('id', uploadId).eq('user_id', session.userId).maybeSingle()
    if (error) throw new Error('无法读取上传记录')
    if (!record || (record.file_id && record.file_id !== fileId)) return {error: denied()}
    const access = await courseAccess(record.course_id)
    if (access.error) return {error: access.error}
    if (!record.file_id) {
      // SourceContext is set in the server-signed upload credential.
      const info = (await describeVodMedia([fileId])).MediaInfoSet?.[0]
      if (info?.BasicInfo?.SourceInfo?.SourceContext !== uploadId) return {error: denied()}
      const {error, data: updated} = await db.from('vod_uploads').update({file_id: fileId, media_url: info.BasicInfo.MediaUrl})
        .eq('id', uploadId).or(`file_id.is.null,file_id.eq.${fileId}`).select('id').maybeSingle()
      if (error || !updated) return {error: denied()}
    }
    return {courseId: access.courseId, record}
  }
  const {data, error} = await db.from('course_chapters').select('course_id').eq('vod_file_id', fileId)
  if (error) throw new Error('无法读取视频归属')
  for (const row of data || []) {
    const access = await courseAccess(row.course_id)
    if (!access.error) return {courseId: access.courseId}
  }
  return {error: denied()}
}
