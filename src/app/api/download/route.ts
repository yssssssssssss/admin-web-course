import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { describeVodMedia } from '@/lib/tencent-transcode-task'
import { mediaAccess } from '@/lib/vod-access'

export const runtime = 'nodejs'

const unavailable = () => NextResponse.json({ error: '视频不可用' }, { status: 404 })

export async function GET(request: Request) {
  if (!await getSessionUser()) return NextResponse.json({ error: '请先登录' }, { status: 401 })
  const params = new URL(request.url).searchParams
  const legacy = params.get('url')
  let fileId = params.get('fileId')
  if (Boolean(legacy) === Boolean(fileId) || (legacy && (legacy.length > 2048 || !URL.canParse(legacy)))) {
    return NextResponse.json({ error: '请提供一个视频标识' }, { status: 400 })
  }

  try {
    // The old URL may only identify a saved chapter. Never fetch it or sign its path.
    if (legacy) {
      const { data, error } = await getSupabaseServiceClient().from('course_chapters')
        .select('vod_file_id').eq('video_url', legacy).not('vod_file_id', 'is', null).limit(1)
      if (error) throw new Error('查询失败')
      fileId = data?.[0]?.vod_file_id
    }
    if (!fileId || !/^\d{1,32}$/.test(fileId)) return unavailable()
    const access = await mediaAccess(fileId)
    if (access.error) return access.error

    const host = process.env.TENCENT_VOD_DOWNLOAD_HOST?.trim().toLowerCase()
    const key = process.env.TENCENT_VOD_DOWNLOAD_KEY
    if (!host || !key || !/^[a-z0-9.-]+$/.test(host)) {
      return NextResponse.json({ error: '尚未配置视频下载域名和签名' }, { status: 503 })
    }
    const media = (await describeVodMedia([fileId])).MediaInfoSet?.find(item => item.FileId === fileId)
    if (!media) return unavailable()
    const candidates = [...(media.TranscodeInfo?.TranscodeSet || []).map(item => item.Url),
      media.BasicInfo?.MediaUrl]
    for (const raw of candidates) {
      if (!raw || !URL.canParse(raw)) continue
      const url = new URL(raw)
      if (url.protocol !== 'https:' || url.host !== host || url.username || url.password ||
          !/\.mp4$/i.test(url.pathname)) continue
      if (legacy) {
        const original = new URL(legacy)
        if (original.origin !== url.origin || original.pathname !== url.pathname) continue
      }
      // Tencent VOD Key URL signing covers the media directory. No optional playback limits.
      const directory = url.pathname.slice(0, url.pathname.lastIndexOf('/') + 1)
      if (directory === '/') continue
      const t = (Math.floor(Date.now()/1000) + 300).toString(16)
      const us = randomBytes(8).toString('hex')
      const sign = createHash('md5').update(key + directory + t + us).digest('hex')
      url.search = new URLSearchParams({ t, us, sign }).toString()
      url.hash = ''
      return NextResponse.redirect(url, { status: 302, headers: {
        'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
      } })
    }
    return unavailable()
  } catch {
    return NextResponse.json({ error: '获取下载地址失败' }, { status: 502 })
  }
}
