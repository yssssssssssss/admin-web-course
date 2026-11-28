import {mediaAccess} from '@/lib/vod-access'
import { NextResponse } from 'next/server'
import { isTencentConfigured, updateVodCover } from '@/lib/tencent'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!isTencentConfigured()) {
    return NextResponse.json({ error: '腾讯云凭据未配置' }, { status: 400 })
  }
  const body = (await request.json().catch(() => ({}))) as { fileId?: string; coverUrl?: string }
  if (!body.fileId || !body.coverUrl) {
    return NextResponse.json({ error: '缺少 fileId 或 coverUrl' }, { status: 400 })
  }
  try {
    const access = await mediaAccess(body.fileId)
    if (access.error) return access.error
    const data = await updateVodCover(body.fileId, body.coverUrl)
    return NextResponse.json({ ok: true, data })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: '更新封面失败' }, { status: 500 })
  }
}