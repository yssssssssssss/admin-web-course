import { NextResponse } from 'next/server'
import { commitUpload, isTencentConfigured } from '@/lib/tencent'

type CommitUploadBody = {
  vodSessionKey: string
  subAppId?: string
}

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!isTencentConfigured()) {
    return NextResponse.json({ error: '腾讯云凭据未配置' }, { status: 400 })
  }

  const body = (await request.json().catch(() => ({}))) as CommitUploadBody
  if (!body.vodSessionKey) {
    return NextResponse.json({ error: '缺少 VodSessionKey' }, { status: 400 })
  }

  try {
    const data = await commitUpload(body.vodSessionKey, body.subAppId)
    return NextResponse.json(data)
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: '提交上传失败' }, { status: 500 })
  }
}
