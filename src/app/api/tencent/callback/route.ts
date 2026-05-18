import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { describeMediaInfos } from '@/lib/tencent'
import { hasTranscodedVideoOutput, isTranscodedVodUrl, pickBestVideoUrl } from '@/lib/tencent-video-url'
import type { DescribeMediaInfosResponse } from 'tencentcloud-sdk-nodejs/tencentcloud/services/vod/v20180717/vod_models'

export const runtime = 'nodejs'

type VodEventPayload = {
  EventType?: string
  FileId?: string
  ProcedureStateChangeEvent?: {
    FileId?: string
    TaskId?: string
    Status?: string
    SessionContext?: string
    MediaProcessResultSet?: unknown[]
    FileName?: string
  }
  TranscodeTaskCompleteEvent?: {
    FileId?: string
    Status?: string
  }
  [key: string]: unknown
}

type MediaQuality = 'hls' | 'mp4' | 'other' | ''

type ParsedMediaInfo = {
  mediaUrl: string
  coverUrl: string
  duration: number | null
  quality: MediaQuality
}

const extractFileId = (payload: VodEventPayload) => {
  if (payload.FileId) return payload.FileId
  if (payload.ProcedureStateChangeEvent?.FileId) return payload.ProcedureStateChangeEvent.FileId
  if (payload.TranscodeTaskCompleteEvent?.FileId) return payload.TranscodeTaskCompleteEvent.FileId
  return null
}

const getNestedValue = (obj: unknown, path: (string | number)[]) => {
  let cur: unknown = obj
  for (const key of path) {
    if (cur && typeof cur === 'object' && key in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[key as string]
    } else {
      return undefined
    }
  }
  return cur
}

const parseDurationValue = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = parseFloat(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

const parseMediaInfo = (data: DescribeMediaInfosResponse): ParsedMediaInfo => {
  // 提取媒体信息集，处理不同的数据格式
  const mediaInfoSet = (getNestedValue(data, ['MediaInfoSet']) as unknown[]) || 
                      (getNestedValue(data, ['data', 'MediaInfoSet']) as unknown[]) || []
  const info = Array.isArray(mediaInfoSet) ? mediaInfoSet[0] : undefined
  
  // 直接从回调数据中提取MediaProcessResultSet
  const procedureEvent = (getNestedValue(data, ['ProcedureStateChangeEvent']) as Record<string, unknown>) || {}
  const mediaProcessResultSet = (getNestedValue(data, ['MediaProcessResultSet']) as Record<string, unknown>[]) || 
                               (getNestedValue(procedureEvent, ['MediaProcessResultSet']) as Record<string, unknown>[]) || 
                               (getNestedValue(info, ['MediaProcessResultSet']) as Record<string, unknown>[]) || []
  
  console.log(`[回调] parseMediaInfo: MediaProcessResultSet长度=${mediaProcessResultSet.length}`)
  
  if (!info) {
    console.warn('[回调] parseMediaInfo: 未找到有效的媒体信息')
    return {
      mediaUrl: '',
      coverUrl: '',
      duration: null,
      quality: ''
    }
  }
  
  const basic = (getNestedValue(info, ['BasicInfo']) as Record<string, unknown>) || {}
  const meta = (getNestedValue(info, ['MetaData']) as Record<string, unknown>) || {}

  // 1. 从MediaProcessResultSet中提取MP4 URL
  let mp4UrlFromProcess = ''
  for (const processResult of mediaProcessResultSet) {
    const type = typeof processResult['Type'] === 'string' ? (processResult['Type'] as string) : ''
    console.log(`[回调] parseMediaInfo: MediaProcessResult类型=${type}`)
    
    // 检查是否为转码任务
    const transcodeTask = getNestedValue(processResult, ['TranscodeTask']) as Record<string, unknown> || {}
    if (Object.keys(transcodeTask).length > 0) {
      console.log(`[回调] parseMediaInfo: 找到转码任务:`, JSON.stringify(transcodeTask).substring(0, 100) + '...')
      
      const status = typeof transcodeTask['Status'] === 'string' ? (transcodeTask['Status'] as string) : ''
      if (status === 'SUCCESS') {
        const output = (getNestedValue(transcodeTask, ['Output']) as Record<string, unknown>) || {}
        const url = typeof output['Url'] === 'string' ? (output['Url'] as string) : ''
        const height = typeof output['Height'] === 'number' ? (output['Height'] as number) : 0
        const width = typeof output['Width'] === 'number' ? (output['Width'] as number) : 0
        const container = typeof output['Container'] === 'string' ? (output['Container'] as string) : ''
        
        console.log(`[回调] parseMediaInfo: 转码任务输出 - URL=${url.substring(0, 80)}..., 分辨率=${width}x${height}, 容器=${container}`)
        
        // 如果是MP4格式，优先选择720p
        if (url && url.toLowerCase().endsWith('.mp4')) {
          if (height === 720) {
            mp4UrlFromProcess = url
            console.log(`[回调] parseMediaInfo: 找到720p MP4 URL: ${url.substring(0, 80)}...`)
            break
          } else if (!mp4UrlFromProcess) {
            mp4UrlFromProcess = url
            console.log(`[回调] parseMediaInfo: 找到MP4 URL: ${url.substring(0, 80)}...`)
          }
        }
      }
    }
    
    // 检查是否为自适应流任务（生成m3u8）
    const adaptiveTask = getNestedValue(processResult, ['AdaptiveDynamicStreamingTask']) as Record<string, unknown> || {}
    if (Object.keys(adaptiveTask).length > 0) {
      console.log(`[回调] parseMediaInfo: 找到自适应流任务:`, JSON.stringify(adaptiveTask).substring(0, 100) + '...')
      
      const status = typeof adaptiveTask['Status'] === 'string' ? (adaptiveTask['Status'] as string) : ''
      if (status === 'SUCCESS') {
        const output = (getNestedValue(adaptiveTask, ['Output']) as Record<string, unknown>) || {}
        const url = typeof output['Url'] === 'string' ? (output['Url'] as string) : ''
        console.log(`[回调] parseMediaInfo: 自适应流任务输出 - URL=${url.substring(0, 80)}...`)
      }
    }
  }

  // 2. 获取转码任务列表
  const transcodeSet = (getNestedValue(info, ['TranscodeInfo', 'TranscodeSet']) as unknown[]) || []
  const transcodeTaskSet = (getNestedValue(info, ['TranscodeInfo', 'TranscodeTaskSet']) as unknown[]) || []
  const transcodeTasks = transcodeSet.length ? transcodeSet : transcodeTaskSet
  
  console.log(`[回调] parseMediaInfo: 转码任务数量=${transcodeTasks.length}`)

  // 优先选择720p MP4格式
  const find720pMp4Url = () => {
    for (const t of transcodeTasks) {
      const url1 = getNestedValue(t, ['Url'])
      const url2 = getNestedValue(t, ['Output', 'Url'])
      const url = typeof url1 === 'string' ? url1 : typeof url2 === 'string' ? url2 : ''
      
      if (!url || !url.toLowerCase().endsWith('.mp4')) continue
      
      // 检查视频质量
      const height1 = getNestedValue(t, ['Height'])
      const height2 = getNestedValue(t, ['Output', 'Height'])
      const height = typeof height1 === 'number' ? height1 : typeof height2 === 'number' ? height2 : 0
      
      const bitrate1 = getNestedValue(t, ['Bitrate'])
      const bitrate2 = getNestedValue(t, ['Output', 'Bitrate'])
      const bitrate = typeof bitrate1 === 'number' ? bitrate1 : typeof bitrate2 === 'number' ? bitrate2 : 0
      
      console.log(`[回调] parseMediaInfo: 转码任务 - URL=${url.substring(0, 50)}..., 分辨率=${height}p, 码率=${bitrate}`)
      
      // 优先选择720p
      if (height === 720) {
        console.log(`[回调] parseMediaInfo: 找到720p MP4 URL: ${url.substring(0, 50)}...`)
        return url
      }
    }
    return ''
  }
  
  // 通用MP4选择器
  const pickMp4Url = () => {
    for (const t of transcodeTasks) {
      const url1 = getNestedValue(t, ['Url'])
      const url2 = getNestedValue(t, ['Output', 'Url'])
      const url = typeof url1 === 'string' ? url1 : typeof url2 === 'string' ? url2 : ''
      
      if (url && url.toLowerCase().endsWith('.mp4')) {
        console.log(`[回调] parseMediaInfo: 找到MP4 URL: ${url.substring(0, 50)}...`)
        return url
      }
    }
    return ''
  }

  // 优先级：1. 从MediaProcessResultSet提取的MP4 2. 720p MP4 3. 其他MP4 4. 基础URL
  const url720pMp4 = find720pMp4Url()
  const urlMp4 = url720pMp4 || pickMp4Url()
  
  const basicPlayUrl = typeof basic['PlayUrl'] === 'string' ? (basic['PlayUrl'] as string) : ''
  const basicMediaUrl = typeof basic['MediaUrl'] === 'string' ? (basic['MediaUrl'] as string) : ''
  
  // 最终URL选择优先级统一交给共享选择器，避免源片 MP4 覆盖转码 MP4。
  const fallbackMediaUrl = mp4UrlFromProcess || url720pMp4 || urlMp4 || basicPlayUrl || basicMediaUrl || ''
  const mediaUrl = pickBestVideoUrl(info, fallbackMediaUrl)
  
  console.log(`[回调] parseMediaInfo: URL选择结果 - 从Process提取=${!!mp4UrlFromProcess}, 720pMP4=${!!url720pMp4}, MP4=${!!urlMp4}, basic=${!!basicPlayUrl}`)
  console.log(`[回调] parseMediaInfo: 最终选择URL=${mediaUrl.substring(0, 80)}...`)

  // 获取封面URL
  let coverUrl = typeof basic['CoverUrl'] === 'string' ? (basic['CoverUrl'] as string) : ''
  
  // 从MediaProcessResultSet中提取封面URL
  for (const processResult of mediaProcessResultSet) {
    const coverTask = getNestedValue(processResult, ['CoverBySnapshotTask']) as Record<string, unknown> || {}
    if (Object.keys(coverTask).length > 0) {
      const status = typeof coverTask['Status'] === 'string' ? (coverTask['Status'] as string) : ''
      if (status === 'SUCCESS') {
        const output = (getNestedValue(coverTask, ['Output']) as Record<string, unknown>) || {}
        const taskCoverUrl = typeof output['CoverUrl'] === 'string' ? (output['CoverUrl'] as string) : ''
        if (taskCoverUrl) {
          coverUrl = taskCoverUrl
          console.log(`[回调] parseMediaInfo: 从MediaProcessResultSet找到封面URL: ${coverUrl.substring(0, 80)}...`)
          break
        }
      }
    }
  }
  
  // 获取时长
  const duration = parseDurationValue(meta['Duration']) ?? parseDurationValue(basic['Duration']) ?? null
  
  // 确定质量
  let quality: MediaQuality = ''
  if (mediaUrl.toLowerCase().includes('.m3u8')) {
    quality = 'hls'
  } else if (hasTranscodedVideoOutput(info) || isTranscodedVodUrl(mediaUrl) || mp4UrlFromProcess || url720pMp4 || urlMp4) {
    quality = 'mp4'
  } else if (mediaUrl) {
    quality = 'other'
  }

  return {
    mediaUrl,
    coverUrl,
    duration,
    quality,
  }
}

export async function POST(request: Request) {
  // 生成唯一请求ID，便于追踪整个回调处理流程
  const requestId = `callback_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
  
  // 记录完整请求信息
  console.log(`[回调] ${requestId} 收到回调请求`)
  
  // 记录请求头信息
  const headers = Object.fromEntries(request.headers.entries());
  console.log(`[回调] ${requestId} 请求头:`, JSON.stringify({
    'content-type': headers['content-type'],
    'user-agent': headers['user-agent'],
    'x-real-ip': headers['x-real-ip'] || headers['x-forwarded-for']
  }))
  
  // 解析请求体
  const payload = (await request.json().catch((err) => {
    console.error(`[回调] ${requestId} 解析请求体失败:`, err)
    return {}
  })) as VodEventPayload
  
  // 记录完整payload（脱敏处理）
  console.log(`[回调] ${requestId} 完整payload:`, JSON.stringify({
    EventType: payload.EventType,
    FileId: payload.FileId,
    ProcedureStateChangeEvent: {
      Status: payload.ProcedureStateChangeEvent?.Status,
      FileId: payload.ProcedureStateChangeEvent?.FileId,
      TaskId: payload.ProcedureStateChangeEvent?.TaskId,
      FileName: payload.ProcedureStateChangeEvent?.FileName,
      SessionContext: payload.ProcedureStateChangeEvent?.SessionContext
    },
    TranscodeTaskCompleteEvent: payload.TranscodeTaskCompleteEvent
  }))
  
  const fileId = extractFileId(payload)
  const sessionContext = payload.ProcedureStateChangeEvent?.SessionContext
  const fileName = payload.ProcedureStateChangeEvent?.FileName
  
  console.log(`[回调] ${requestId} 提取的关键信息: FileId=${fileId}, SessionContext=${sessionContext}, FileName=${fileName}, EventType=${payload.EventType}`)
  
  // 至少需要一个匹配条件
  if ((fileId || sessionContext) && payload.EventType) {
    const supabase = getSupabaseServiceClient()
    
    // 解析事件状态
    const isSuccess = 
      payload.EventType === 'TranscodeComplete' || 
      payload.TranscodeTaskCompleteEvent?.Status === 'SUCCESS' ||
      (payload.EventType === 'ProcedureStateChanged' && (payload.ProcedureStateChangeEvent?.Status === 'SUCCESS' || payload.ProcedureStateChangeEvent?.Status === 'FINISH')) ||
      payload.ProcedureStateChangeEvent?.Status === 'SUCCESS' ||
      payload.ProcedureStateChangeEvent?.Status === 'FINISH'
    
    const isFailed = 
      payload.EventType === 'TranscodeFail' || 
      payload.TranscodeTaskCompleteEvent?.Status === 'FAIL' ||
      (payload.EventType === 'ProcedureStateChanged' && (payload.ProcedureStateChangeEvent?.Status === 'FAIL' || payload.ProcedureStateChangeEvent?.Status === 'TERMINATED')) ||
      payload.ProcedureStateChangeEvent?.Status === 'FAIL' ||
      payload.ProcedureStateChangeEvent?.Status === 'TERMINATED'
    
    console.log(`[回调] 事件状态解析: EventType=${payload.EventType}, isSuccess=${isSuccess}, isFailed=${isFailed}`)
    
    // 转码状态映射
    const transcodeStatusMap: Record<string, string> = {
      'success': 'FINISH',
      'failed': 'FAILED',
      'processing': 'PROCESSING'
    }
    
    const status = isSuccess ? 'success' : isFailed ? 'failed' : 'processing'
    const transcodeStatus = transcodeStatusMap[status]
    
    console.log(`[回调] 转码状态映射: status=${status}, transcodeStatus=${transcodeStatus}`)
    
    const updatePayload: Record<string, unknown> = {
      transcoding_status: transcodeStatus
    }

    if (isSuccess) {
      console.log(`[回调] 开始处理成功事件，准备获取媒体信息: FileId=${fileId}`)
      
      // 添加重试机制，最多重试3次
      let parsedMediaInfo: ParsedMediaInfo | null = null;
      const maxRetries = 3;
      let retryCount = 0;
      
      // 确保fileId是字符串
      if (typeof fileId === 'string') {
        while (retryCount < maxRetries && !parsedMediaInfo?.mediaUrl) {
          try {
            retryCount++;
            console.log(`[回调] 调用describeMediaInfos获取媒体信息 (重试${retryCount}/${maxRetries}): FileId=${fileId}`)
            
            const mediaResponse = await describeMediaInfos([fileId])
            console.log(`[回调] describeMediaInfos调用成功，返回数据:`, JSON.stringify(mediaResponse).substring(0, 200) + '...')
            
            // 检查响应格式并提取媒体数据
            const mediaData = mediaResponse.success ? mediaResponse.data : mediaResponse
            console.log(`[回调] 提取的媒体数据:`, JSON.stringify(mediaData).substring(0, 200) + '...')
            
            parsedMediaInfo = parseMediaInfo(mediaData)
            console.log(`[回调] parseMediaInfo解析结果:`, parsedMediaInfo)
            
            // 如果获取到了有效的媒体URL，跳出循环
            if (parsedMediaInfo.mediaUrl) {
              break;
            }
            
            // 如果没有获取到有效的媒体URL，等待后重试
            if (retryCount < maxRetries) {
              console.log(`[回调] 未获取到有效媒体URL，等待1秒后重试: FileId=${fileId}`)
              await new Promise(resolve => setTimeout(resolve, 1000))
            }
            
          } catch (error) {
            console.error(`[回调] describeMediaInfos 调用失败 (重试${retryCount}/${maxRetries}):`, error)
            
            // 如果还有重试机会，等待后重试
            if (retryCount < maxRetries) {
              console.log(`[回调] 调用失败，等待2秒后重试: FileId=${fileId}`)
              await new Promise(resolve => setTimeout(resolve, 2000))
            } else {
              // 重试次数用完，标记为失败
              console.error(`[回调] 多次调用describeMediaInfos失败，放弃重试: FileId=${fileId}`)
              updatePayload.transcoding_status = 'FAILED'
              updatePayload.transcoding_error = error instanceof Error ? error.message : '获取媒体信息失败'
            }
          }
        }
      } else {
        console.error(`[回调] 无法获取媒体信息，FileId无效: ${fileId}`)
        updatePayload.transcoding_status = 'FAILED'
        updatePayload.transcoding_error = 'FileId无效，无法获取媒体信息'
      }
      
      // 方案：转码成功时，更新为转码后的 720p MP4 URL
      if (parsedMediaInfo && parsedMediaInfo.mediaUrl) {
        console.log(`[回调] 转码完成，FileId=${fileId}, 新URL=${parsedMediaInfo.mediaUrl.substring(0, 80)}, 质量=${parsedMediaInfo.quality}`)
        
        // 更新 updatePayload
        updatePayload.video_url = parsedMediaInfo.mediaUrl
        updatePayload.transcoding_error = null
        
        // 更新封面图（如果转码后生成了新的封面）
        if (parsedMediaInfo.coverUrl) {
          updatePayload.cover_image_url = parsedMediaInfo.coverUrl
          console.log(`[回调] 更新封面图: FileId=${fileId}, coverUrl=${parsedMediaInfo.coverUrl.substring(0, 50)}...`)
        }
        
        // 时长字段暂不更新，数据库中没有该字段
        if (parsedMediaInfo.duration !== null && parsedMediaInfo.duration > 0) {
          console.log(`[回调] 转码视频时长: FileId=${fileId}, duration=${parsedMediaInfo.duration}秒`)
        }
      } else {
        console.warn(`[回调] 多次尝试后仍未获取到有效媒体URL: FileId=${fileId}`)
        updatePayload.transcoding_status = 'FAILED'
        updatePayload.transcoding_error = '多次尝试后仍未获取到有效媒体URL'
      }
    } else if (isFailed) {
      // 转码失败，记录错误信息
      const errorMessage = payload.EventType === 'TranscodeFail' ? '转码失败' : '任务流执行失败'
      updatePayload.transcoding_error = errorMessage
      console.error(`[回调] 转码失败: FileId=${fileId}, EventType=${payload.EventType}, 错误信息=${errorMessage}`)
    } else {
      console.log(`[回调] 转码进行中: FileId=${fileId}, EventType=${payload.EventType}`)
    }

    console.log(`[回调] 准备更新数据库，updatePayload:`, updatePayload)
    
    // 多重匹配策略，确保回调能可靠匹配到记录
    let matched = false;
    
    const hasAffectedRows = (count: number | null) => (count ?? 0) > 0

    // 1. 优先使用 SessionContext 匹配记录（这是主要的匹配方式）
    if (sessionContext) {
      console.log(`[回调] ${requestId} 执行数据库更新: table=course_chapters, transcoding_task_id=${sessionContext}`)
      const { error: chapterError, count: chapterCount } = await supabase
        .from('course_chapters')
        .update(updatePayload, { count: 'exact' })
        .eq('transcoding_task_id', sessionContext)
      
      if (chapterError) {
        console.error(`[回调] ${requestId} 通过SessionContext更新章节状态失败`, chapterError)
      } else if (hasAffectedRows(chapterCount)) {
        console.log(`[回调] ${requestId} 成功通过SessionContext更新章节: SessionContext=${sessionContext}, 更新字段=${Object.keys(updatePayload).join(', ')}, 影响行数=${chapterCount || 0}`)
        matched = true;
      } else {
        console.warn(`[回调] ${requestId} SessionContext未匹配到记录: SessionContext=${sessionContext}, 将继续尝试FileId匹配`)
      }
    }
    
    // 2. 如果SessionContext匹配失败，使用FileId + 文件名进行匹配
    if (fileId && !matched) {
      // 获取文件名
      const fileName = payload.ProcedureStateChangeEvent?.FileName || '';
      console.log(`[回调] ${requestId} 尝试通过FileId + 文件名匹配: FileId=${fileId}, FileName=${fileName}`)
      
      // 先尝试精确匹配FileId
      const { error: chapterErrorByFileId, count: chapterCountByFileId } = await supabase
        .from('course_chapters')
        .update(updatePayload, { count: 'exact' })
        .eq('transcoding_task_id', fileId)
      
      if (chapterErrorByFileId) {
        console.error(`[回调] ${requestId} 通过FileId更新章节状态失败`, chapterErrorByFileId)
      } else if (hasAffectedRows(chapterCountByFileId)) {
        console.log(`[回调] ${requestId} 成功通过FileId更新章节: FileId=${fileId}, 更新字段=${Object.keys(updatePayload).join(', ')}, 影响行数=${chapterCountByFileId}`)
        matched = true;
      } else {
        console.warn(`[回调] ${requestId} FileId未精确匹配到记录: FileId=${fileId}`)
      }
      
      // 如果FileId精确匹配失败，尝试使用video_url包含FileId进行匹配
      if (!matched) {
        console.log(`[回调] ${requestId} 通过URL匹配执行数据库更新: table=course_chapters, video_url like %${fileId}%`)
        const { error: urlMatchError, count: urlMatchCount } = await supabase
          .from('course_chapters')
          .update(updatePayload, { count: 'exact' })
          .like('video_url', `%${fileId}%`)
        
        if (urlMatchError) {
          console.error(`[回调] ${requestId} 通过URL匹配更新章节失败`, urlMatchError)
        } else if (hasAffectedRows(urlMatchCount)) {
          console.log(`[回调] ${requestId} 成功通过URL匹配更新章节: FileId=${fileId}, 更新字段=${Object.keys(updatePayload).join(', ')}, 影响行数=${urlMatchCount || 0}`)
          matched = true;
        } else {
          console.warn(`[回调] ${requestId} URL匹配未命中: video_url like %${fileId}%`)
        }
      }
      
      // 如果URL匹配失败，尝试使用文件名进行辅助匹配
      if (!matched && fileName) {
        console.log(`[回调] ${requestId} 通过文件名匹配执行数据库更新: table=course_chapters, video_url like %${fileId}% AND title like %${fileName}%`)
        const { error: nameMatchError, count: nameMatchCount } = await supabase
          .from('course_chapters')
          .update(updatePayload, { count: 'exact' })
          .like('video_url', `%${fileId}%`)
          .like('title', `%${fileName}%`)
        
        if (nameMatchError) {
          console.error(`[回调] ${requestId} 通过文件名匹配更新章节失败`, nameMatchError)
        } else if (hasAffectedRows(nameMatchCount)) {
          console.log(`[回调] ${requestId} 成功通过文件名匹配更新章节: FileId=${fileId}, FileName=${fileName}, 更新字段=${Object.keys(updatePayload).join(', ')}, 影响行数=${nameMatchCount || 0}`)
          matched = true;
        } else {
          console.warn(`[回调] ${requestId} 文件名辅助匹配未命中: FileId=${fileId}, FileName=${fileName}`)
        }
      }
    }
    
    // 3. 如果所有匹配方式都失败，记录错误日志
    if (!matched) {
      console.error(`[回调] ${requestId} 所有匹配方式都失败: FileId=${fileId}, SessionContext=${sessionContext}, EventType=${payload.EventType}`)
      console.error(`[回调] ${requestId} 回调payload:`, JSON.stringify(payload, null, 2))
    }
    
    // 记录回调处理完成
    console.log(`[回调] ${requestId} 回调处理完成，匹配结果: ${matched ? '成功' : '失败'}`)
  } else {
    console.warn(`[回调] ${requestId} 缺少必要参数: fileId=${fileId}, EventType=${payload.EventType}`)
  }
  
  console.log(`[回调] ${requestId} 回调处理完成，返回响应: { ok: true }`)
  return NextResponse.json({ ok: true, requestId })
}
