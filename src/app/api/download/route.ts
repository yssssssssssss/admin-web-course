import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const target = url.searchParams.get('url') || ''
  const filename = url.searchParams.get('filename') || 'video.mp4'
  if (!target) {
    return NextResponse.json({ error: '缺少 url' }, { status: 400 })
  }
  const res = await fetch(target)
  if (!res.ok) {
    return NextResponse.json({ error: '下载源不可用' }, { status: 502 })
  }
  const ct = res.headers.get('content-type') || 'application/octet-stream'
  const body = res.body as unknown as ReadableStream
  return new Response(body, {
    headers: {
      'Content-Type': ct,
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}