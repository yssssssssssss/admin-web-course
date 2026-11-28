import {NextResponse} from 'next/server'
import {mediaAccess} from '@/lib/vod-access'
import {describeVodMedia} from '@/lib/tencent-transcode-task'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const fileId = params.get('fileId')
  const access = await mediaAccess(fileId, params.get('uploadId'))
  if (access.error) return access.error
  return NextResponse.json(await describeVodMedia([fileId!]))
}
