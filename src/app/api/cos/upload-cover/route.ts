import { courseAccess } from '@/lib/course-access'
import { NextResponse } from 'next/server'
import COS from 'cos-nodejs-sdk-v5'

export const runtime = 'nodejs'

const getCosClient = () => {
  const secretId = process.env.TENCENT_SECRET_ID || ''
  const secretKey = process.env.TENCENT_SECRET_KEY || ''
  if (!secretId || !secretKey) {
    throw new Error('COS 凭据未配置')
  }
  return new COS({ SecretId: secretId, SecretKey: secretKey })
}

export async function POST(request: Request) {
  const query = new URL(request.url).searchParams
  const chapter = query.get('chapterId')
  const access = await courseAccess(chapter || query.get('courseId'), !!chapter)
  if (access.error) return access.error
  // 获取配置（兼容 TENCENT_COS_ 和 COS_ 前缀）
  const bucket = process.env.TENCENT_COS_BUCKET || process.env.COS_BUCKET || ''
  const region = process.env.TENCENT_COS_REGION || process.env.COS_REGION || ''

  if (!bucket || !region) {
    console.error('缺少 COS 存储桶或地域配置')
    return NextResponse.json({ error: '缺少 COS 环境变量配置' }, { status: 400 })
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('file') as File | null
  if (!(file instanceof File)) {
    return NextResponse.json({ error: '缺少 file 字段' }, { status: 400 })
  }

  const name = (file as File).name || 'cover.jpg'
  const key = `covers/${Date.now()}-${name}`
  const type = file.type || 'image/jpeg'
  const buf = Buffer.from(await file.arrayBuffer())

  try {
    const cos = getCosClient()
    await new Promise<void>((resolve, reject) => {
      cos.putObject(
        {
          Bucket: bucket,
          Region: region,
          Key: key,
          Body: buf,
          ContentType: type,
          ContentLength: buf.length,
          Headers: { 'x-cos-acl': 'public-read' },
        },
        (err) => {
          if (err) reject(err)
          else resolve()
        }
      )
    })
    const coverUrl = `https://${bucket}.cos.${region}.myqcloud.com/${key}`
    return NextResponse.json({ coverUrl })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: '封面上传失败' }, { status: 500 })
  }
}
