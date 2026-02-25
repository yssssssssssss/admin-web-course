import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY! // 使用服务角色密钥，具有更高权限
    );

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

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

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

    const originalCategoryId = originalChapter.category_id;

    // 2. 根据章节分类名称查询对应的分类ID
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

    const category_id = categoryData.id;

    // 3. 查询该章节分类下已存在的所有视频课程，获取最大的章节编号
    const { data: maxChapter, error: maxError } = await supabase
      .from('course_chapters')
      .select('chapter_number')
      .eq('course_id', courseId)
      .eq('category_id', category_id)
      .order('chapter_number', { ascending: false })
      .limit(1)
      .single();

    if (maxError && maxError.code !== 'PGRST116') {
      console.error('查询最大章节编号失败:', maxError);
      return NextResponse.json({ error: '查询最大章节编号失败' }, { status: 500 });
    }

    // 4. 自动分配新的章节编号（最大编号+1）
    const newChapterNumber = maxChapter ? (maxChapter.chapter_number as number) + 1 : 1;

    // 5. 将视频课程所属的章节分类ID与章节编号一并更新
    const { error: updateError } = await supabase
      .from('course_chapters')
      .update({ 
        category_id, 
        chapter_number: newChapterNumber,
        chapter_group: chapters_category // 同时更新chapter_group字段
      })
      .eq('id', chapterId)
      .eq('course_id', courseId);

    if (updateError) {
      console.error(updateError);
      return NextResponse.json({ error: '更新章节分类与编号失败' }, { status: 500 });
    }

    // 6. 如果原分类ID与新分类ID不同，重新计算原分类下其他章节的编号
    if (originalCategoryId && originalCategoryId !== category_id) {
      // 获取原分类下所有剩余的章节
      const { data: remainingChapters, error: remainingChaptersError } = await supabase
        .from('course_chapters')
        .select('id, chapter_number')
        .eq('course_id', courseId)
        .eq('category_id', originalCategoryId)
        .order('chapter_number', { ascending: true });

      if (remainingChaptersError) {
        console.error('查询原分类下剩余章节失败:', remainingChaptersError);
        // 不返回错误，继续执行
      } else if (remainingChapters && remainingChapters.length > 0) {
        // 重新计算原分类下章节的编号
        for (let i = 0; i < remainingChapters.length; i++) {
          const chapter = remainingChapters[i];
          const newChapterNumber = i + 1;
          
          await supabase
            .from('course_chapters')
            .update({ chapter_number: newChapterNumber })
            .eq('id', chapter.id)
            .eq('course_id', courseId);
        }
      }
    }

    return NextResponse.json({ success: true, newChapterNumber });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: '服务器内部错误' }, { status: 500 });
  }
}
