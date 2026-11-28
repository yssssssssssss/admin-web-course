import {logVodEvent} from '@/lib/vod-log'
import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isUuid } from '@/lib/course-access'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { readTranscodeTask } from '@/lib/tencent-transcode-task'

export async function POST(request: Request) {
  const key = process.env.TENCENT_VOD_CALLBACK_SIGN_KEY
  if (!key) return NextResponse.json({error: '回调验签未配置'}, {status: 503})
  const event = await request.json().catch(() => null)
  const params = new URL(request.url).searchParams
  const t = String(event?.T ?? params.get('T') ?? params.get('t') ?? '')
  const sign = String(event?.Sign ?? params.get('Sign') ?? params.get('sign') ?? '')
  const expected = createHash('md5').update(key + t).digest()
  const now = Math.floor(Date.now() / 1000)
  if (!event || !/^\d+$/.test(t) || Number(t) <= now || Number(t) > now + 660 ||
      !/^[0-9a-f]{32}$/i.test(sign) || !timingSafeEqual(expected, Buffer.from(sign, 'hex'))) {
    return NextResponse.json({error: '回调凭据无效或已过期'}, {status: 403})
  }
  const upload = event.FileUploadEvent
  const task = event.ProcedureStateChangeEvent
  const info = upload?.MediaBasicInfo
  const context = info?.SourceInfo?.SourceContext ?? task?.SessionContext
  const fileId = upload?.FileId ?? task?.FileId
  const taskId = upload?.ProcedureTaskId ?? task?.TaskId
  const db = getSupabaseServiceClient()
  if (typeof fileId !== 'string' || !/^\d+$/.test(fileId)) return NextResponse.json({})
  if (isUuid(context)) {
    const {error} = await db.from('vod_uploads').update({
      file_id: fileId, ...(taskId ? {task_id: taskId} : {}), ...(info?.MediaUrl ? {media_url: info.MediaUrl} : {}),
    }).eq('id', context).or(`file_id.is.null,file_id.eq.${fileId}`)
    if (error) return NextResponse.json({error: '上传记录暂未同步'}, {status: 503})
  }
  if (task && typeof taskId === 'string' && /^[a-z0-9_-]+$/i.test(taskId)) {
    const state = readTranscodeTask({Status: task.Status, ProcedureTask: task, RequestId: ''})
    const {error} = await db.from('course_chapters').update({
        transcoding_status: state?.status || 'PROCESSING', transcoding_task_id: taskId,
        ...(state?.status === 'FINISH' ? {video_url: state.videoUrl, transcoding_error: null} : state?.status === 'FAILED' ? {transcoding_error: state.error} : {}),
      }).eq('vod_file_id', fileId).eq('transcoding_status','PROCESSING')
        .or(`transcoding_task_id.is.null,transcoding_task_id.eq.${fileId},transcoding_task_id.eq.${taskId}`)
    if (error) return NextResponse.json({error: '章节状态暂未同步'}, {status: 503})
  }
  logVodEvent('notification', {uploadId:isUuid(context) ? context : undefined, fileId, taskId})
  return NextResponse.json({})
}
