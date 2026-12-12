import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';
import {courseAccess} from '@/lib/course-access';

// POST /api/courses/[courseId]/chapters_category
// 直接添加章节分类
export async function POST(req: NextRequest, { params }: { params: Promise<{ courseId: string }> }) {
  try {
    const { courseId } = await params;
    const { chapters_category } = await req.json();

    if (!courseId || !chapters_category) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient()

    // 检查是否已存在相同名称的章节分类
    const { data: existingCategory, error: existingErr } = await supabase
      .from('chapters_category')
      .select('*')
      .eq('course_id', access.courseId)
      .eq('chapters_category', chapters_category)
      .maybeSingle();
    
    if (existingErr && existingErr.code !== 'PGRST116') {
      console.error('查询章节分类失败:', existingErr);
      return NextResponse.json({ error: '查询章节分类失败' }, { status: 500 });
    }
    
    if (existingCategory) {
      return NextResponse.json({ error: '该章节分类名称已存在' }, { status: 400 });
    }

    // 查询当前课程下所有章节分类的最大chapters_sort值
    const { data: maxSortData, error: maxSortError } = await supabase
      .from('chapters_category')
      .select('chapters_sort')
      .eq('course_id', access.courseId)
      .order('chapters_sort', { ascending: false })
      .limit(1)
      .maybeSingle();
    
    if (maxSortError) {
      console.error('查询最大排序值失败:', maxSortError);
      return NextResponse.json({ error: '查询最大排序值失败' }, { status: 500 });
    }
    
    // 计算新的排序值：最大排序值 + 1，如果没有则为1
    const newSort = maxSortData ? (maxSortData.chapters_sort || 0) + 1 : 1;

    // 直接写入chapters_category表添加章节分类，使用自动计算的排序值
    const { data: categoryData, error: categoryError } = await supabase
      .from('chapters_category')
      .insert({
        chapters_category,
        course_id: access.courseId,
        chapters_sort: newSort
      })
      .select('*')
      .single();

    if (categoryError) {
      console.error('添加章节分类失败:', categoryError);
      return NextResponse.json({ error: '添加章节分类失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '添加成功',
      data: categoryData
    });
  } catch (error) {
    console.error('添加章节分类失败:', error);
    return NextResponse.json({ error: '添加失败' }, { status: 500 });
  }
}

// PATCH /api/courses/[courseId]/chapters_category
// 更新章节分类
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ courseId: string }> }) {
  try {
    const { courseId } = await params;
    const { id, chapters_category, chapters_sort } = await req.json();

    if (!courseId || !id) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient()

    // 构建更新数据
    const updateData: { chapters_category?: string; chapters_sort?: number } = {};
    if (chapters_category !== undefined) {
      updateData.chapters_category = chapters_category;
    }
    if (chapters_sort !== undefined) {
      updateData.chapters_sort = chapters_sort;
    }

    // 更新章节类别表
    const { data: categoryData, error: categoryError } = await supabase.from('chapters_category')
      .update(updateData)
      .eq('id', id)
      .eq('course_id', access.courseId)
      .select('*')
      .single();

    if (categoryError) {
      console.error('更新章节分类失败:', categoryError);
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '更新成功',
      data: categoryData
    });
  } catch (error) {
    console.error('更新章节名称失败:', error);
    return NextResponse.json({ error: '更新失败' }, { status: 500 });
  }
}

// DELETE /api/courses/[courseId]/chapters_category
// 删除章节分类
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ courseId: string }> }) {
  try {
    const { courseId } = await params;
    const { id: categoryId } = await req.json();

    if (!courseId || !categoryId) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient()

    // 检查是否有课程关联到该章节分类
    const { count: chapterCount, error: chapterCountError } = await supabase
      .from('course_chapters')
      .select('id', { count: 'exact' })
      .eq('category_id', categoryId).eq('course_id', access.courseId);

    if (chapterCountError) {
      console.error('检查章节关联失败:', chapterCountError);
      return NextResponse.json({ error: '检查章节关联失败' }, { status: 500 });
    }

    if (chapterCount && chapterCount > 0) {
      return NextResponse.json({ error: '该章节分类下仍有关联课程，请先移除所有关联课程后再尝试删除' }, { status: 400 });
    }

    // 删除章节分类
    const { error: deleteError } = await supabase
      .from('chapters_category')
      .delete()
      .eq('id', categoryId)
      .eq('course_id', access.courseId);

    if (deleteError) {
      console.error('删除章节分类失败:', deleteError);
      return NextResponse.json({ error: '删除失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '删除成功'
    });
  } catch (error) {
    console.error('删除章节分类失败:', error);
    return NextResponse.json({ error: '删除失败' }, { status: 500 });
  }
}