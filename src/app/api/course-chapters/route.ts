import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/server-session'
import { getSupabaseServiceClient } from '@/lib/supabase'

type CreateChapterPayload = {
  title: string
  description?: string
  cover_image_url?: string
  video_url: string
  class_name: string
  chapter_group: string
  chapter_number: number
  course_id: string
}

export async function POST(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = (await request.json().catch(() => ({}))) as Partial<CreateChapterPayload>
  
  // 验证必填字段
  if (!body.title || !body.video_url || !body.course_id || !body.class_name || !body.chapter_group || body.chapter_number === undefined) {
    return NextResponse.json({ error: '请填写完整的章节信息' }, { status: 400 })
  }

  const supabase = getSupabaseServiceClient()
  
  try {
    // 先验证course_id是否存在
    const { data: courseData, error: courseError } = await supabase
      .from('courses')
      .select('course_id')
      .eq('course_id', body.course_id)
      .single()
    
    if (courseError || !courseData) {
      return NextResponse.json({ error: '指定的课程不存在' }, { status: 404 })
    }
    
    if (!courseData) {
      return NextResponse.json({ error: '指定的课程不存在' }, { status: 404 })
    }
    
    // 插入章节数据
    const { data, error } = await supabase
      .from('course_chapters')
      .insert({
        title: body.title,
        description: body.description ?? '',
        cover_image_url: body.cover_image_url ?? null,
        video_url: body.video_url,
        class_name: body.class_name,
        chapter_group: body.chapter_group,
        chapter_number: body.chapter_number,
        course_id: body.course_id,
        user_id: session.userId
      })
      .select('*')
      .single()

    if (error) {
      console.error('插入章节失败:', error)
      return NextResponse.json({ error: '保存章节失败', details: error?.message || String(error) }, { status: 500 })
    }

    return NextResponse.json({ chapter: data })
  } catch (error) {
    console.error('处理章节请求异常:', error)
    return NextResponse.json({ error: '服务器内部错误' }, { status: 500 })
  }
}

// 获取章节列表的GET方法
export async function GET(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  
  const url = new URL(request.url)
  const courseId = url.searchParams.get('course_id')
  const userId = url.searchParams.get('user_id')
  const endpoint = url.pathname.split('/').pop()
  
  const supabase = getSupabaseServiceClient()
  
  try {
    // 获取去重的章节名称列表
    if (endpoint === 'chapter-names' && userId) {
      // 首先获取用户的所有课程
      const { data: courses, error: coursesError } = await supabase
        .from('courses')
        .select('course_id')
        .eq('owner_id', userId)
      
      if (coursesError) {
        throw coursesError
      }
      
      if (!courses || courses.length === 0) {
        return NextResponse.json([])
      }
      
      const courseIds = courses.map(course => course.course_id)
      
      // 获取这些课程的所有章节名称，并去重
      const { data: chapters, error: chaptersError } = await supabase
        .from('course_chapters')
        .select('chapter_group')
        .in('course_id', courseIds)
        .neq('chapter_group', null)
        .neq('chapter_group', '')
      
      if (chaptersError) {
        throw chaptersError
      }
      
      // 去重并返回
      const uniqueChapterNames = Array.from(new Set(
        chapters
          .filter(chapter => chapter.chapter_group)
          .map(chapter => chapter.chapter_group as string)
      ))
      
      return NextResponse.json(uniqueChapterNames.sort())
    }
    
    // 原有的获取章节列表逻辑
    let query = supabase.from('course_chapters').select('*')
    
    if (courseId) {
      query = query.eq('course_id', courseId)
    }
    
    // 按章节编号排序
    query = query.order('chapter_number', { ascending: true })
    
    const { data, error } = await query
    
    if (error) {
      console.error('查询章节失败:', error)
      return NextResponse.json({ error: '查询章节失败' }, { status: 500 })
    }
    
    return NextResponse.json(data ?? [])
  } catch (error) {
    console.error('获取章节数据失败:', error)
    return NextResponse.json({ error: '获取章节数据失败' }, { status: 500 })
  }
}

// 更新章节的PUT方法
export async function PUT(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  
  const body = (await request.json().catch(() => ({}))) as {
    id: string
    title?: string
    description?: string
    cover_image_url?: string
    video_url?: string
    class_name?: string
    chapter_group?: string
    chapter_number?: number
  }
  
  if (!body.id) {
    return NextResponse.json({ error: '缺少章节ID' }, { status: 400 })
  }
  
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('course_chapters')
    .update({
      title: body.title,
      description: body.description,
      cover_image_url: body.cover_image_url,
      video_url: body.video_url,
      class_name: body.class_name,
      chapter_group: body.chapter_group,
      chapter_number: body.chapter_number,
    })
    .eq('id', body.id)
    .select('*')
    .single()
  
  if (error) {
    console.error('更新章节失败:', error)
    return NextResponse.json({ error: '更新章节失败' }, { status: 500 })
  }
  
  return NextResponse.json({ chapter: data })
}

// 删除章节的DELETE方法
export async function DELETE(request: Request) {
  const session = await getSessionUser()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  
  const url = new URL(request.url)
  const id = url.searchParams.get('id') || ''
  
  if (!id) {
    return NextResponse.json({ error: '缺少章节ID' }, { status: 400 })
  }
  
  const supabase = getSupabaseServiceClient()
  const { error } = await supabase.from('course_chapters').delete().eq('id', id)
  
  if (error) {
    console.error('删除章节失败:', error)
    return NextResponse.json({ error: '删除章节失败' }, { status: 500 })
  }
  
  return NextResponse.json({ success: true })
}
