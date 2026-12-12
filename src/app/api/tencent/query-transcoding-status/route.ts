import {courseAccess} from '@/lib/course-access'
import {getSessionUser} from '@/lib/server-session'
import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { describeVodMedia, describeTranscodeTask } from '@/lib/tencent-transcode-task'
import { hasTranscodedVideoOutput, isLikelySourceVodUrl, pickBestVideoUrl } from '@/lib/tencent-video-url'

export const runtime = 'nodejs'

const isBlank = (value?: string | null) => !value || !value.trim()

type MediaResponse = Awaited<ReturnType<typeof describeVodMedia>>
type MediaInfo = NonNullable<MediaResponse['MediaInfoSet']>[number]

// Accept both the SDK result and the wrapper used by the media API.
function getMediaInfoSet(response: MediaResponse | { success: true; data: MediaResponse }) {
  const data = 'success' in response ? response.data : response
  return data.MediaInfoSet ?? []
}

// Some callbacks include task details not declared on the SDK's media response.
function taskStatuses(group: unknown, key: string): string[] {
  if (!group || typeof group !== 'object') return []
  const tasks: unknown = Reflect.get(group, key)
  if (!Array.isArray(tasks)) return []
  return tasks.map(task => String(task?.Status || '').toUpperCase()).filter(Boolean)
}

const getMediaTranscodeState = (info: MediaInfo) => {
  const statuses = [
    ...taskStatuses(info.TranscodeInfo, 'TranscodeTaskSet'),
    ...taskStatuses('ProcedureInfo' in info ? info.ProcedureInfo : null, 'ProcedureTaskSet'),
  ]

  return {
    isComplete: hasTranscodedVideoOutput(info),
    isFailed: statuses.some((status) => status === 'FAIL' || status === 'FAILED' || status === 'TERMINATED'),
  }
}

export async function GET(request: Request) {
  if (!await getSessionUser()) return NextResponse.json({error: '请先登录'}, {status: 401})
  const { searchParams } = new URL(request.url)
  const taskId = searchParams.get('taskId')
  const chapterId = searchParams.get('chapterId')
  
  if (!taskId && !chapterId) {
    return NextResponse.json({ error: '缺少必要参数 taskId 或 chapterId' }, { status: 400 })
  }
  
  try {
    const supabase = getSupabaseServiceClient()
    
    // 1. 从数据库获取当前转码状态
    let query = supabase
      .from('course_chapters')
      .select('id, course_id, vod_file_id, title, video_url, transcoding_status, transcoding_task_id, transcoding_error')
      .limit(1)
    
    // 根据提供的参数选择查询条件
    if (taskId) {
      query = query.eq('transcoding_task_id', taskId)
    } else if (chapterId) {
      query = query.eq('id', chapterId)
    }
    
    const { data: chapters, error: chapterError } = await query
    
    if (chapterError) {
      console.error('查询章节转码状态失败:', chapterError)
      return NextResponse.json({ error: '查询转码状态失败' }, { status: 500 })
    }
    
    const chapter = chapters?.[0]
    
    if (!chapter) return NextResponse.json({error: '未找到对应的转码任务'}, {status: 404})
    const access = await courseAccess(chapter.course_id)
    if (access.error) return access.error

    // 2. 需要查询腾讯云的场景：
    // - 仍在处理中
    // - 已完成但video_url为空（用于历史回填）
    // - 已完成但仍是腾讯云源片地址（转码产物后补）
    let latestStatus = chapter.transcoding_status
    let latestVideoUrl = chapter.video_url
    let latestError = chapter.transcoding_error
    
    const shouldSyncFromTencent =
      latestStatus === 'PROCESSING' ||
      latestStatus === 'UPLOADING' ||
      (latestStatus === 'FINISH' && (isBlank(latestVideoUrl) || isLikelySourceVodUrl(latestVideoUrl)))

    let progress: number | null = null
    let task = null
    if (latestStatus === 'PROCESSING' && (chapter.transcoding_task_id || chapter.vod_file_id)) {
      try {
        task = await describeTranscodeTask(chapter.transcoding_task_id || chapter.vod_file_id)
      } catch (error) {
        console.warn('无法读取腾讯云任务详情，回退到媒体状态', error)
      }
    }
    if (task) {
      latestStatus = task.status
      progress = task.progress
      if (task.status === 'FINISH') latestVideoUrl = task.videoUrl
      latestError = task.status === 'FAILED' ? task.error : null
    }

    if (shouldSyncFromTencent && !task) {
      try {
        // 获取最新媒体信息，使用chapter的transcoding_task_id而不是taskId参数
        // 因为当使用chapterId查询时，taskId参数可能为空
        const mediaFileId = chapter.vod_file_id || chapter.transcoding_task_id
        const mediaData = await describeVodMedia([mediaFileId])
        
        // 解析媒体信息
        const mediaInfoSet = getMediaInfoSet(mediaData)
        if (mediaInfoSet.length > 0) {
          const info = mediaInfoSet[0]
          
          const { isComplete: isTranscodeComplete, isFailed: isTranscodeFailed } = getMediaTranscodeState(info)
          
          // 更新状态
          if (isTranscodeComplete) {
            latestStatus = 'FINISH'

            const bestUrl = pickBestVideoUrl(info, latestVideoUrl)
            if (bestUrl) {
              latestVideoUrl = bestUrl
            }
            
            latestError = null
          } else if (isTranscodeFailed) {
            latestStatus = 'FAILED'
            latestError = '转码失败'
          } else if (isBlank(latestVideoUrl)) {
            // 状态未变化但缺失URL，尝试回填可用播放地址
            const bestUrl = pickBestVideoUrl(info, latestVideoUrl)
            if (bestUrl) {
              latestVideoUrl = bestUrl
              latestError = null
            }
          }
        }
      } catch (tencentError) {
        console.error('查询腾讯云转码状态失败:', tencentError)
        // 不影响返回，继续使用数据库中的状态
      }
    }
    
    const resolvedTask = task?.taskId || chapter.transcoding_task_id
    if (resolvedTask !== chapter.transcoding_task_id || latestStatus !== chapter.transcoding_status || latestVideoUrl !== chapter.video_url || latestError !== chapter.transcoding_error) {
      // 回调或替换视频可能先完成，避免旧查询覆盖新任务。
      let update = supabase.from('course_chapters')
        .update({ transcoding_task_id: resolvedTask, transcoding_status: latestStatus, video_url: latestVideoUrl, transcoding_error: latestError })
        .eq('id', chapter.id)
        .eq('transcoding_status', chapter.transcoding_status)
      update = chapter.transcoding_task_id == null ? update.is('transcoding_task_id', null) : update.eq('transcoding_task_id', chapter.transcoding_task_id)
      if (chapter.vod_file_id) update = update.eq('vod_file_id', chapter.vod_file_id)
      const {data: saved,error} = await update.select('id').maybeSingle()
      if (error || !saved) return NextResponse.json({ error: '章节状态已变化或未能同步，请刷新' }, { status: error ? 500 : 409 })
    }

    return NextResponse.json({
      success: true,
      data: {
        chapter_id: chapter.id,
        transcoding_progress: latestStatus === 'FINISH' ? 100 : progress,
        title: chapter.title,
        video_url: latestVideoUrl,
        transcoding_status: latestStatus,
        previous_task_id: chapter.transcoding_task_id,
        transcoding_task_id: resolvedTask,
        transcoding_error: latestError
      }
    })
  } catch (error) {
    console.error('查询转码状态失败:', error)
    return NextResponse.json({ error: '查询转码状态失败' }, { status: 500 })
  }
}
