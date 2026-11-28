import {logVodEvent} from '@/lib/vod-log'
import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { courseAccess } from '@/lib/course-access'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { fileForHistoricalTask, startChapterTranscode } from '@/lib/tencent-transcode-task'

export async function POST(_request: Request, {params}: {params: Promise<{courseId: string, chapterId: string}>}) {
  const {courseId, chapterId} = await params
  const access = await courseAccess(courseId)
  if (access.error) return access.error
  const db = getSupabaseServiceClient()
  const {data: chapter, error} = await db.from('course_chapters')
    .select('vod_file_id,transcoding_task_id,transcoding_status').eq('course_id', access.courseId)
    .eq('id', chapterId).maybeSingle()
  if (error) return NextResponse.json({error: '读取章节失败'}, {status: 503})
  if (!chapter) return NextResponse.json({error: '未找到章节'}, {status: 404})
  if (chapter.transcoding_status === 'PROCESSING') return NextResponse.json({success: true, ...chapter})
  try {
    const previous = chapter.transcoding_task_id
    const fileId = chapter.vod_file_id || (previous && (/^\d+$/.test(previous) ? previous : await fileForHistoricalTask(previous)))
    if (!fileId) return NextResponse.json({error: '无法确认原视频编号，请核对或重新选择视频'}, {status: 409})
    // Repeating a request for the same generation uses Tencent's idempotent SessionId.
    const sessionId = createHash('sha256').update([chapterId, fileId, previous].join('/')).digest('hex').slice(0, 50)
    const task = await startChapterTranscode(fileId, sessionId)
    if (!task.TaskId) throw new Error('missing task')
    let update = db.from('course_chapters').update({vod_file_id: fileId, transcoding_status: 'PROCESSING',
      transcoding_task_id: task.TaskId, transcoding_error: null}).eq('id', chapterId).eq('course_id', access.courseId)
    update = previous == null ? update.is('transcoding_task_id', null) : update.eq('transcoding_task_id', previous)
    const {data, error: saveError} = await update.select('transcoding_task_id,transcoding_status').maybeSingle()
    if (saveError || !data) return NextResponse.json({error: '章节已变化，请刷新状态'}, {status: 409})
    logVodEvent('retry_started', {chapterId,fileId,taskId:task.TaskId})
    return NextResponse.json({success: true, ...data})
  } catch {
    return NextResponse.json({error: '无法确认转码任务，请稍后重试'}, {status: 503})
  }
}
