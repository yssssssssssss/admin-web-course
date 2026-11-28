import { Client } from 'tencentcloud-sdk-nodejs/tencentcloud/services/vod/v20180717/vod_client'
import type { DescribeTaskDetailResponse } from 'tencentcloud-sdk-nodejs/tencentcloud/services/vod/v20180717/vod_models'
import { pickBestVideoUrl } from './tencent-video-url'

function vodClient() {
  const secretId = process.env.TENCENT_SECRET_ID
  const secretKey = process.env.TENCENT_SECRET_KEY
  if (!secretId || !secretKey) throw new Error('服务器未配置腾讯云密钥')
  return new Client({
    credential: { secretId, secretKey },
    region: process.env.TENCENT_REGION || 'ap-guangzhou',
    profile: { httpProfile: { reqTimeout: 10 } },
  })
}

const application = () => process.env.TENCENT_SUB_APP_ID ? { SubAppId: Number(process.env.TENCENT_SUB_APP_ID) } : {}

export const describeVodMedia = (fileIds: string[]) =>
  vodClient().DescribeMediaInfos({ ...application(), FileIds: fileIds })

export function readTranscodeTask(detail: DescribeTaskDetailResponse) {
  const tasks = detail.ProcedureTask?.MediaProcessResultSet?.flatMap(item => item.TranscodeTask ? [item.TranscodeTask] : []) || []
  const failed = tasks.find(task => task.Status === 'FAIL')
  if (failed || detail.Status === 'ABORTED') {
    return { status: 'FAILED', progress: null, error: failed?.Message || '转码任务失败或已终止' } as const
  }
  const videoUrl = pickBestVideoUrl(detail.ProcedureTask)
  if (tasks.length && tasks.every(task => task.Status === 'SUCCESS') && videoUrl) {
    return { status: 'FINISH', progress: 100, videoUrl } as const
  }
  if (detail.Status === 'FINISH' || (!tasks.length && detail.Status !== 'WAITING' && detail.Status !== 'PROCESSING')) return null

  // 多个转码规格全部完成后才可交付，显示其中最慢一项的真实进度。
  const percentages = tasks.map(task => task.Status === 'SUCCESS' ? 100 : task.Progress)
  const progress = percentages.length && percentages.every((value): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100)
    ? Math.min(...percentages) : null
  return { status: 'PROCESSING', progress } as const
}

async function fetchTranscodeTask(identifier: string) {
  const client = vodClient()
  const app = application()
  let taskId = identifier
  // 上传时章节记录的是 FileId，手动重试时可能已经记录了 Procedure TaskId。
  if (/^\d+$/.test(identifier)) {
    const list = await client.DescribeTasks({ ...app, FileId: identifier, Sort: { Field: 'CreateTime', Order: 'Desc' } })
    const task = list.TaskSet?.find(item => item.TaskType === 'Procedure' && item.FileId === identifier)
    if (!task?.TaskId) return null
    taskId = task.TaskId
  }
  const state = readTranscodeTask(await client.DescribeTaskDetail({ ...app, TaskId: taskId }))
  return state ? {...state, taskId} : null
}

const inFlightTasks = new Map<string, ReturnType<typeof fetchTranscodeTask>>()

export function describeTranscodeTask(identifier: string) {
  const existing = inFlightTasks.get(identifier)
  if (existing) return existing
  const task = fetchTranscodeTask(identifier).finally(() => inFlightTasks.delete(identifier))
  inFlightTasks.set(identifier, task)
  return task
}

export function startChapterTranscode(fileId: string, sessionId: string) {
  return vodClient().ProcessMediaByProcedure({...application(), FileId: fileId,
    ProcedureName: process.env.TENCENT_PROCEDURE_NAME || 'transcodeMP4', SessionId: sessionId})
}
export async function fileForHistoricalTask(taskId: string) {
  return (await vodClient().DescribeTaskDetail({...application(), TaskId: taskId})).ProcedureTask?.FileId
}
