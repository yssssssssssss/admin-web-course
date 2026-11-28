import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { describeVodMedia, describeTranscodeTask } from '@/lib/tencent-transcode-task'
import { hasTranscodedVideoOutput, isLikelySourceVodUrl, pickBestVideoUrl } from '@/lib/tencent-video-url'

export const runtime = 'nodejs'

const isBlank = (value?: string | null) => !value || !value.trim()

const getMediaInfoSet = (mediaData: any) => {
  const data = mediaData?.success ? mediaData.data : mediaData
  return data?.MediaInfoSet || []
}

const getMediaTranscodeState = (info: any) => {
  const transcodeTaskSet = info?.TranscodeInfo?.TranscodeTaskSet || []
  const procedureTaskSet = info?.ProcedureInfo?.ProcedureTaskSet || []
  const statuses = [...transcodeTaskSet, ...procedureTaskSet]
    .map((task) => String(task?.Status || '').toUpperCase())
    .filter(Boolean)

  return {
    isComplete: statuses.some((status) => status === 'SUCCESS' || status === 'FINISH') || hasTranscodedVideoOutput(info),
    isFailed: statuses.some((status) => status === 'FAIL' || status === 'FAILED' || status === 'TERMINATED'),
  }
}

export async function GET(request: Request) {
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
      .select('id, title, video_url, transcoding_status, transcoding_task_id, transcoding_error')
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
    
    // 如果没有找到章节，但是有taskId，直接查询腾讯云的转码状态
    if (!chapter && taskId) {
      try {
        // 直接查询腾讯云获取最新状态
        const mediaData = await describeVodMedia([taskId])
        
        // 解析媒体信息
        const mediaInfoSet = getMediaInfoSet(mediaData)
        if (mediaInfoSet.length > 0) {
          const info = mediaInfoSet[0]
          
          const { isComplete: isTranscodeComplete, isFailed: isTranscodeFailed } = getMediaTranscodeState(info)
          
          // 获取转码后的视频URL
          const bestUrl = isTranscodeComplete ? pickBestVideoUrl(info) : ''
          
          // 查找使用该taskId的章节
          const { data: chaptersWithTaskId, error: chaptersError } = await supabase
            .from('course_chapters')
            .select('id')
            .eq('transcoding_task_id', taskId)
            .limit(1)
          
          if (chaptersError) {
            console.error('查询使用该taskId的章节失败:', chaptersError)
          } else if (chaptersWithTaskId && chaptersWithTaskId.length > 0) {
            // 更新章节的转码状态和视频URL
            const updatePayload: Record<string, string> = {
              transcoding_status: isTranscodeComplete ? 'FINISH' : isTranscodeFailed ? 'FAILED' : 'PROCESSING',
            }
            if (bestUrl) updatePayload.video_url = bestUrl

            await supabase
              .from('course_chapters')
              .update(updatePayload)
              .eq('id', chaptersWithTaskId[0].id)
          }
          
          // 返回转码状态，即使没有找到章节
          return NextResponse.json({
            success: true,
            data: {
              transcoding_status: isTranscodeComplete ? 'FINISH' : isTranscodeFailed ? 'FAILED' : 'PROCESSING',
              transcoding_task_id: taskId,
              video_url: bestUrl
            }
          })
        } else {
          return NextResponse.json({ error: '未找到对应的转码任务' }, { status: 404 })
        }
      } catch (tencentError) {
        console.error('查询腾讯云转码状态失败:', tencentError)
        return NextResponse.json({ error: '查询转码状态失败' }, { status: 500 })
      }
    } else if (!chapter) {
      return NextResponse.json({ error: '未找到对应的转码任务' }, { status: 404 })
    }
    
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
    if (latestStatus === 'PROCESSING' && chapter.transcoding_task_id) {
      try {
        task = await describeTranscodeTask(chapter.transcoding_task_id)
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
        const mediaFileId = chapter.transcoding_task_id || chapter.id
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
    
    if (latestStatus !== chapter.transcoding_status || latestVideoUrl !== chapter.video_url || latestError !== chapter.transcoding_error) {
      // 回调或替换视频可能先完成，避免旧查询覆盖新任务。
      const { data: saved, error } = await supabase.from('course_chapters')
        .update({ transcoding_status: latestStatus, video_url: latestVideoUrl, transcoding_error: latestError })
        .eq('id', chapter.id)
        .eq('transcoding_task_id', chapter.transcoding_task_id)
        .eq('transcoding_status', chapter.transcoding_status)
        .select('id')
        .maybeSingle()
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
        transcoding_task_id: chapter.transcoding_task_id,
        transcoding_error: latestError
      }
    })
  } catch (error) {
    console.error('查询转码状态失败:', error)
    return NextResponse.json({ error: '查询转码状态失败' }, { status: 500 })
  }
}
