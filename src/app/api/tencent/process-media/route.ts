import {NextResponse} from 'next/server'
import {mediaAccess} from '@/lib/vod-access'
import {getSupabaseServiceClient} from '@/lib/supabase'
import {POST as retryChapter} from '../../courses/[courseId]/chapters/[chapterId]/transcode/route'

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}))
  const access = await mediaAccess(body.fileId)
  if (access.error) return access.error
  const {data} = await getSupabaseServiceClient().from('course_chapters').select('id')
    .eq('course_id', access.courseId).eq('vod_file_id', body.fileId).limit(1).maybeSingle()
  if (!data) return NextResponse.json({error: '找不到视频章节'}, {status: 404})
  const response = await retryChapter(request, {params: Promise.resolve({courseId: access.courseId!, chapterId: data.id})})
  if (!response.ok) return response
  const {transcoding_task_id} = await response.json()
  return NextResponse.json({Response: {TaskId: transcoding_task_id}})
}
