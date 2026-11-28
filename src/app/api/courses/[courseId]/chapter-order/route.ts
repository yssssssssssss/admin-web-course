import {NextResponse} from 'next/server'
import {courseAccess} from '@/lib/course-access'
import {getSupabaseServiceClient} from '@/lib/supabase'

export async function POST(request: Request, {params}: {params: Promise<{courseId: string}>}) {
  const access = await courseAccess((await params).courseId)
  if (access.error) return access.error
  const body = await request.json().catch(() => null)
  if (!body || !['chapters','categories','delete'].includes(body.kind)) {
    return NextResponse.json({error: '排序请求无效'}, {status: 400})
  }
  const {error} = await getSupabaseServiceClient().rpc('save_chapter_order', {
    p_course: access.courseId, p_actor: access.session.userId, p_kind: body.kind,
    p_rows: body.rows ?? [], p_chapter: body.chapterId ?? null, p_category: body.categoryId || null,
  })
  return error ? NextResponse.json({error: '顺序未保存，请刷新后重试'}, {status: 409}) : NextResponse.json({success:true})
}
