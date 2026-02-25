import { NextResponse } from 'next/server'
import { applyUpload, isTencentConfigured } from '@/lib/tencent'

type ApplyUploadRequest = {
  mediaName?: string
  mediaType?: string
  coverType?: string
  procedureName?: string
}

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!isTencentConfigured()) {
    return NextResponse.json({ error: '腾讯云凭据未配置，无法申请上传通道' }, { status: 400 })
  }

  const body = (await request.json().catch(() => ({}))) as ApplyUploadRequest

  try {
    const data = await applyUpload(body)
    return NextResponse.json(data)
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: '申请上传地址失败' }, { status: 500 })
  }
}
