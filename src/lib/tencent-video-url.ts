type UnknownRecord = Record<string, unknown>

type VideoUrlCandidate = {
  url: string
  source: 'transcode' | 'basic'
  definition: number
  width: number
  height: number
  bitrate: number
  status: string
  index: number
}

const PREFERRED_TRANSCODE_DEFINITION = 100030

const asRecord = (value: unknown): UnknownRecord =>
  value && typeof value === 'object' ? value as UnknownRecord : {}

const asArray = (value: unknown): unknown[] => Array.isArray(value) ? value : []

const asString = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

const asNumber = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

const lowerUrl = (url?: string | null) => String(url || '').trim().toLowerCase()

const isVideoUrl = (url: string) => /\.(mp4|m3u8)(?:[?#]|$)/i.test(url)

const isMp4Url = (url: string) => /\.mp4(?:[?#]|$)/i.test(url)

const isFailedStatus = (status: string) => ['FAIL', 'FAILED', 'TERMINATED'].includes(status.toUpperCase())

export const isTranscodedVodUrl = (url?: string | null): boolean => {
  const value = lowerUrl(url)
  if (!value) return false
  return value.includes('vodtrans') || /\/v\.f\d+\.(mp4|m3u8)(?:[?#]|$)/i.test(value)
}

const isTencentVodUrl = (url?: string | null): boolean => {
  const value = lowerUrl(url)
  return value.includes('vod-qcloud.com') || value.includes('myqcloud.com')
}

export const isLikelySourceVodUrl = (url?: string | null): boolean => {
  const value = lowerUrl(url)
  if (!value || !isTencentVodUrl(value) || isTranscodedVodUrl(value)) return false
  return isVideoUrl(value)
}

const readCandidate = (raw: unknown, source: VideoUrlCandidate['source'], index: number): VideoUrlCandidate | null => {
  const item = asRecord(raw)
  const output = asRecord(item.Output)
  const url = asString(item.Url) || asString(output.Url)

  if (!url || !isVideoUrl(url)) return null

  const status = asString(item.Status) || asString(output.Status)
  if (isFailedStatus(status)) return null

  return {
    url,
    source,
    definition: asNumber(item.Definition) || asNumber(output.Definition),
    width: asNumber(item.Width) || asNumber(output.Width),
    height: asNumber(item.Height) || asNumber(output.Height),
    bitrate: asNumber(item.Bitrate) || asNumber(output.Bitrate),
    status,
    index,
  }
}

const collectProcessCandidates = (processSet: unknown[], startIndex: number): VideoUrlCandidate[] => {
  const candidates: VideoUrlCandidate[] = []
  let index = startIndex

  for (const processResult of processSet) {
    const result = asRecord(processResult)
    const transcodeTask = asRecord(result.TranscodeTask)
    const output = asRecord(transcodeTask.Output)
    const candidate = readCandidate({
      ...output,
      Status: transcodeTask.Status,
    }, 'transcode', index)
    index += 1

    if (candidate) candidates.push(candidate)
  }

  return candidates
}

const collectCandidates = (info: unknown): VideoUrlCandidate[] => {
  const root = asRecord(info)
  const transcodeInfo = asRecord(root.TranscodeInfo)
  const procedureInfo = asRecord(root.ProcedureInfo)
  const basicInfo = asRecord(root.BasicInfo)
  const candidates: VideoUrlCandidate[] = []
  let index = 0

  for (const item of asArray(transcodeInfo.TranscodeSet)) {
    const candidate = readCandidate(item, 'transcode', index)
    index += 1
    if (candidate) candidates.push(candidate)
  }

  for (const item of asArray(transcodeInfo.TranscodeTaskSet)) {
    const candidate = readCandidate(item, 'transcode', index)
    index += 1
    if (candidate) candidates.push(candidate)
  }

  const rootProcessCandidates = collectProcessCandidates(asArray(root.MediaProcessResultSet), index)
  index += rootProcessCandidates.length
  candidates.push(...rootProcessCandidates)

  for (const task of asArray(procedureInfo.ProcedureTaskSet)) {
    const taskRecord = asRecord(task)
    const processCandidates = collectProcessCandidates(asArray(taskRecord.MediaProcessResultSet), index)
    index += processCandidates.length
    candidates.push(...processCandidates)
  }

  for (const url of [asString(basicInfo.PlayUrl), asString(basicInfo.MediaUrl)]) {
    if (!url || !isVideoUrl(url)) continue
    candidates.push({
      url,
      source: 'basic',
      definition: 0,
      width: 0,
      height: 0,
      bitrate: 0,
      status: '',
      index,
    })
    index += 1
  }

  return candidates
}

const dedupeCandidates = (candidates: VideoUrlCandidate[]): VideoUrlCandidate[] => {
  const seen = new Set<string>()
  const result: VideoUrlCandidate[] = []

  for (const candidate of candidates) {
    if (seen.has(candidate.url)) continue
    seen.add(candidate.url)
    result.push(candidate)
  }

  return result
}

const isPreferredDefinition = (candidate: VideoUrlCandidate): boolean =>
  candidate.definition === PREFERRED_TRANSCODE_DEFINITION ||
  /\/v\.f100030\.mp4(?:[?#]|$)/i.test(candidate.url)

const scoreCandidate = (candidate: VideoUrlCandidate): number => {
  let score = 0

  if (candidate.source === 'transcode') score += 1000
  if (isTranscodedVodUrl(candidate.url)) score += 1000
  if (isMp4Url(candidate.url)) score += 300
  if (isPreferredDefinition(candidate)) score += 5000
  if (candidate.status.toUpperCase() === 'SUCCESS') score += 100

  const shortSide = Math.min(
    candidate.width || Number.MAX_SAFE_INTEGER,
    candidate.height || Number.MAX_SAFE_INTEGER,
  )
  if (shortSide === 720) score += 50

  if (candidate.bitrate > 0) score -= Math.min(candidate.bitrate / 1000, 20)

  return score
}

const pickFromCandidates = (candidates: VideoUrlCandidate[]): string => {
  const sorted = dedupeCandidates(candidates)
    .slice()
    .sort((left, right) => {
      const byScore = scoreCandidate(right) - scoreCandidate(left)
      if (byScore !== 0) return byScore
      return left.index - right.index
    })

  return sorted[0]?.url || ''
}

export const hasTranscodedVideoOutput = (info: unknown): boolean =>
  dedupeCandidates(collectCandidates(info)).some((candidate) =>
    candidate.source === 'transcode' || isTranscodedVodUrl(candidate.url),
  )

export const pickBestVideoUrl = (info: unknown, currentUrl?: string | null): string => {
  const candidates = dedupeCandidates(collectCandidates(info))
  const transcodeCandidates = candidates.filter((candidate) =>
    candidate.source === 'transcode' || isTranscodedVodUrl(candidate.url),
  )

  const bestTranscodeUrl = pickFromCandidates(transcodeCandidates)
  if (bestTranscodeUrl) return bestTranscodeUrl

  if (isTranscodedVodUrl(currentUrl)) return String(currentUrl).trim()

  const bestBasicUrl = pickFromCandidates(candidates.filter((candidate) => candidate.source === 'basic'))
  if (bestBasicUrl) return bestBasicUrl

  return String(currentUrl || '').trim()
}
