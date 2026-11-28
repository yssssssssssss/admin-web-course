import {getSupabaseServiceClient} from '@/lib/supabase'
import { courseAccess } from '@/lib/course-access'
import { NextRequest, NextResponse } from 'next/server';

// GET /api/courses/[courseId]/chapters/[chapterId]
// 根据课程ID和章节ID获取章节详细信息
export async function GET(request: NextRequest, { params }: { params: Promise<{ courseId: string, chapterId: string }> }) {
  try {
    const { courseId, chapterId } = await params;

    // 验证课程ID
    if (!courseId || typeof courseId !== 'string') {
      return NextResponse.json({ error: '无效的课程ID' }, { status: 400 });
    }

    // 验证章节ID
    if (!chapterId || typeof chapterId !== 'string') {
      return NextResponse.json({ error: '无效的章节ID' }, { status: 400 });
    }

    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient();

    // 查询章节信息
    const { data: chapter, error: chapterError } = await supabase
      .from('course_chapters')
      .select('*')
      .eq('id', chapterId)
      .eq('course_id', courseId)
      .single();

    if (chapterError) {
      console.error('查询章节信息失败:', chapterError);
      return NextResponse.json({ error: '查询章节信息失败' }, { status: 500 });
    }

    if (!chapter) {
      return NextResponse.json({ error: '章节不存在' }, { status: 404 });
    }

    return NextResponse.json({ success: true, chapter }, { status: 200 });
  } catch (err) {
    console.error('获取章节信息失败:', err);
    return NextResponse.json({ error: '服务器内部错误' }, { status: 500 });
  }
}

// POST /api/courses/[courseId]/chapters/[chapterId]
// 更新指定课程下的指定章节的章节分类
export async function POST(request: NextRequest, { params }: { params: Promise<{ courseId: string, chapterId: string }> }) {
  try {
    const { courseId, chapterId } = await params;
    // 前端发送的是章节分类名称(chapters_category)，不是章节分类ID(category_id)
    const { chapters_category } = await request.json().catch(() => ({ chapters_category: '' }));

    // 验证章节分类名称
    if (!chapters_category || typeof chapters_category !== 'string') {
      return NextResponse.json({ error: '无效的章节分类名称' }, { status: 400 });
    }

    // 验证课程ID
    if (!courseId || typeof courseId !== 'string') {
      return NextResponse.json({ error: '无效的课程ID' }, { status: 400 });
    }

    // 验证章节ID
    if (!chapterId || typeof chapterId !== 'string') {
      return NextResponse.json({ error: '无效的章节ID' }, { status: 400 });
    }

    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient();

    // 1. 获取原章节的信息，包括原分类ID
    const { data: originalChapter, error: originalChapterError } = await supabase
      .from('course_chapters')
      .select('category_id')
      .eq('id', chapterId)
      .eq('course_id', courseId)
      .single();

    if (originalChapterError) {
      console.error('查询原章节信息失败:', originalChapterError);
      return NextResponse.json({ error: '查询原章节信息失败' }, { status: 500 });
    }

    if (!originalChapter) {
      return NextResponse.json({ error: '章节不存在' }, { status: 404 });
    }

    const { data: categoryData, error: categoryError } = await supabase
      .from('chapters_category')
      .select('id')
      .eq('course_id', courseId)
      .eq('chapters_category', chapters_category)
      .single();

    if (categoryError) {
      console.error('查询章节分类ID失败:', categoryError);
      return NextResponse.json({ error: '查询章节分类ID失败' }, { status: 500 });
    }

    if (!categoryData) {
      return NextResponse.json({ error: '章节分类不存在' }, { status: 404 });
    }

    const {data: newChapterNumber,error} = await getSupabaseServiceClient().rpc('save_chapter_order', {
      p_course:access.courseId, p_actor:access.session.userId, p_kind:'move', p_rows:[],
      p_chapter:chapterId,p_category:categoryData.id,
    })
    if (error) return NextResponse.json({error:'未能保存章节分类'}, {status:409})
    return NextResponse.json({ success: true, newChapterNumber });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: '服务器内部错误' }, { status: 500 });
  }
}
