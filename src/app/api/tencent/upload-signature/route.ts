import {logVodEvent} from '@/lib/vod-log'
import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { mediaAccess } from '@/lib/vod-access'
import { courseAccess, isUuid } from '@/lib/course-access'
import { getSupabaseServiceClient } from '@/lib/supabase'

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}))
  const access = await courseAccess(body.chapterId || body.courseId, !!body.chapterId)
  if (access.error) return access.error
  const secretId = process.env.TENCENT_SECRET_ID
  const secretKey = process.env.TENCENT_SECRET_KEY
  if (!secretId || !secretKey) return NextResponse.json({error: '腾讯云凭据未配置'}, {status: 503})
  const id = body.uploadId ?? randomUUID()
  if (!isUuid(id)) return NextResponse.json({error: '上传编号无效'}, {status: 400})
  const db = getSupabaseServiceClient()
  const {error} = await db.from('vod_uploads').insert({
    id, user_id: access.session.userId, course_id: access.courseId,
    replacement_id: body.chapterId || null, draft: body.draft ?? {},
  })
  if (error?.code === '23505') {
    const {data} = await db.from('vod_uploads').select('id').eq('id', id).eq('user_id', access.session.userId)
      .eq('course_id', access.courseId).eq('saved', false).is('file_id', null).maybeSingle()
    if (!data) return NextResponse.json({error:'上传编号已使用'}, {status:409})
  } else if (error) {
    const limited = error.code === 'P0429'
    return NextResponse.json({error: limited ? '上传请求过于频繁，请稍后重试' : '无法创建上传记录'}, {status: limited ? 429 : 503})
  }
  const now = Math.floor(Date.now() / 1000)
  const params = new URLSearchParams({secretId, currentTimeStamp: String(now), expireTime: String(now + 3600),
    random: String(randomBytes(4).readUInt32BE()), procedure: process.env.TENCENT_PROCEDURE_NAME || 'transcodeMP4',
    sourceContext: id, sessionContext: id, oneTimeValid: '1'})
  if (process.env.TENCENT_SUB_APP_ID) params.set('vodSubAppId', process.env.TENCENT_SUB_APP_ID)
  const plain = Buffer.from(params.toString())
  const signature = Buffer.concat([createHmac('sha1', secretKey).update(plain).digest(), plain]).toString('base64')
  logVodEvent('upload_reserved', {uploadId:id})
  return NextResponse.json({signature, uploadId: id}, {headers: {'Cache-Control': 'no-store'}})
}

// Pending uploads for the current course can be resumed after a page reload.
export async function GET(request: Request) {
  const access = await courseAccess(new URL(request.url).searchParams.get('courseId'))
  if (access.error) return access.error
  const query = new URL(request.url).searchParams
  if (query.has('uploadId') && query.has('fileId')) {
    const recovery = await mediaAccess(query.get('fileId'), query.get('uploadId'))
    // A stale receipt from another account must not disclose its draft.
    if (recovery.error && recovery.error.status !== 404) return recovery.error
  }
  const {data, error} = await getSupabaseServiceClient().from('vod_uploads')
    .select('id,file_id,media_url,draft').eq('course_id', access.courseId).eq('user_id', access.session.userId)
    .eq('saved', false).is('replacement_id', null).not('file_id', 'is', null).order('created_at')
  return error ? NextResponse.json({error: '读取待保存视频失败'}, {status: 503}) : NextResponse.json({uploads: data})
}
