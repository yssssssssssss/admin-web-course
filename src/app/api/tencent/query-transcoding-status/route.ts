import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { describeMediaInfos } from '@/lib/tencent'

export const runtime = 'nodejs'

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
        const mediaData = await describeMediaInfos([taskId])
        
        // 解析媒体信息
        const mediaInfoSet = mediaData.MediaInfoSet || []
        if (mediaInfoSet.length > 0) {
          const info = mediaInfoSet[0]
          
          // 检查转码任务状态
          const transcodeTaskSet = info.TranscodeInfo?.TranscodeTaskSet || []
          const procedureTaskSet = info.ProcedureInfo?.ProcedureTaskSet || []
          
          let isTranscodeComplete = false
          let isTranscodeFailed = false
          let bestUrl = ''
          
          // 检查转码任务
          for (const task of transcodeTaskSet) {
            if (task.Status === 'SUCCESS') {
              isTranscodeComplete = true
              break
            } else if (task.Status === 'FAIL') {
              isTranscodeFailed = true
              break
            }
          }
          
          // 检查任务流
          for (const task of procedureTaskSet) {
            if (task.Status === 'SUCCESS') {
              isTranscodeComplete = true
              break
            } else if (task.Status === 'FAIL') {
              isTranscodeFailed = true
              break
            }
          }
          
          // 获取转码后的视频URL
          if (isTranscodeComplete) {
            const transcodeSet = info.TranscodeInfo?.TranscodeSet || []
            for (const transcode of transcodeSet) {
              if (transcode.Status === 'SUCCESS' && transcode.Url) {
                bestUrl = transcode.Url
                break
              }
            }
          }
          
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
            await supabase
              .from('course_chapters')
              .update({
                transcoding_status: isTranscodeComplete ? 'FINISH' : isTranscodeFailed ? 'FAILED' : 'PROCESSING',
                video_url: bestUrl
              })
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
    
    // 2. 如果转码状态不是 FINISH 或 FAILED，查询腾讯云获取最新状态
    let latestStatus = chapter.transcoding_status
    let latestVideoUrl = chapter.video_url
    let latestError = chapter.transcoding_error
    
    if (latestStatus === 'PROCESSING' || latestStatus === 'UPLOADING') {
      try {
        // 获取最新媒体信息，使用chapter的transcoding_task_id而不是taskId参数
        // 因为当使用chapterId查询时，taskId参数可能为空
        const mediaFileId = chapter.transcoding_task_id || chapter.id
        const mediaData = await describeMediaInfos([mediaFileId])
        
        // 解析媒体信息
        const mediaInfoSet = mediaData.MediaInfoSet || []
        if (mediaInfoSet.length > 0) {
          const info = mediaInfoSet[0]
          
          // 检查转码任务状态
          const transcodeTaskSet = info.TranscodeInfo?.TranscodeTaskSet || []
          const procedureTaskSet = info.ProcedureInfo?.ProcedureTaskSet || []
          
          let isTranscodeComplete = false
          let isTranscodeFailed = false
          
          // 检查转码任务
          for (const task of transcodeTaskSet) {
            if (task.Status === 'SUCCESS') {
              isTranscodeComplete = true
              break
            } else if (task.Status === 'FAIL') {
              isTranscodeFailed = true
              break
            }
          }
          
          // 检查任务流
          for (const task of procedureTaskSet) {
            if (task.Status === 'SUCCESS') {
              isTranscodeComplete = true
              break
            } else if (task.Status === 'FAIL') {
              isTranscodeFailed = true
              break
            }
          }
          
          // 更新状态
          if (isTranscodeComplete) {
            latestStatus = 'FINISH'
            
            // 获取转码后的视频URL
            const transcodeSet = info.TranscodeInfo?.TranscodeSet || []
            let bestUrl = ''
            
            for (const transcode of transcodeSet) {
              if (transcode.Status === 'SUCCESS' && transcode.Url) {
                bestUrl = transcode.Url
                break
              }
            }
            
            if (bestUrl) {
              latestVideoUrl = bestUrl
            }
            
            latestError = null
          } else if (isTranscodeFailed) {
            latestStatus = 'FAILED'
            latestError = '转码失败'
          }
          
          // 如果状态有变化，更新数据库
          if (latestStatus !== chapter.transcoding_status || latestVideoUrl !== chapter.video_url) {
            await supabase
              .from('course_chapters')
              .update({
                transcoding_status: latestStatus,
                video_url: latestVideoUrl,
                transcoding_error: latestError
              })
              .eq('id', chapter.id)
          }
        }
      } catch (tencentError) {
        console.error('查询腾讯云转码状态失败:', tencentError)
        // 不影响返回，继续使用数据库中的状态
      }
    }
    
    return NextResponse.json({
      success: true,
      data: {
        chapter_id: chapter.id,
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
