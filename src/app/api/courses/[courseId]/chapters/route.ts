import { NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/server-session';

// 定义章节数据类型
interface Chapter {
  id: string;
  title: string;
  category_id: string;
  chapter_number: number;
  description: string;
  created_at: string;
  cover_image_url?: string;
  video_url?: string;
  course_id: string;
  // 章节分类信息
  chapters_category?: string;
  chapters_sort?: number;
}

// 获取课程章节分类接口
export async function GET(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  try {
    // 直接使用await解析params
    const resolvedParams = await params;
    const courseId = resolvedParams.courseId as string;
    
    // 验证courseId参数
    if (!courseId || typeof courseId !== 'string') {
      return NextResponse.json({ error: '无效的课程ID' }, { status: 400 });
    }

    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 获取Supabase客户端
    const supabase = getSupabaseServiceClient();

    // 先验证课程是否属于当前用户
    let { data: courseData, error: courseError } = await supabase
      .from('courses')
      .select('user_id')
      .eq('id', courseId)
      .maybeSingle();
    if (courseError || !courseData) {
      const r2 = await supabase
        .from('courses')
        .select('user_id')
        .eq('course_id', courseId)
        .maybeSingle();
      courseData = r2.data as any
      courseError = r2.error
    }

    if (courseError || !courseData) {
      console.error('课程不存在:', courseError);
      return NextResponse.json({ error: '课程不存在' }, { status: 404 });
    }

    // 检查课程是否属于当前用户
    if (courseData.user_id !== sessionUser.userId) {
      return NextResponse.json({ error: '无权访问该课程' }, { status: 403 });
    }
    
    // 查询章节分类信息
    const { data: categoryData, error: categoryError } = await supabase
      .from('chapters_category')
      .select('*')
      .eq('course_id', courseId)
      .order('chapters_sort', { ascending: true });

    if (categoryError) {
      console.error('查询章节分类失败:', categoryError);
      return NextResponse.json({ error: '查询章节分类失败' }, { status: 500 });
    }

    // 验证通过后，查询指定课程的章节
    const { data: chaptersData, error: chaptersError } = await supabase
      .from('course_chapters')
      .select(`
        id, title, category_id, chapter_number, description, created_at, cover_image_url, video_url, course_id, transcoding_status, transcoding_task_id, transcoding_error
      `)
      .eq('course_id', courseId);
    
    if (chaptersError) {
      console.error('查询章节失败:', chaptersError);
      return NextResponse.json({ error: '查询章节失败' }, { status: 500 });
    }
    
    // 将章节分类信息预构建索引，避免 O(n*m) 查找
    const categoryById = new Map(
      (categoryData || []).map((category) => [category.id, category])
    );

    const chaptersWithCategory = chaptersData.map(chapter => {
      const category = categoryById.get(chapter.category_id);
      return {
        ...chapter,
        chapters_category: category?.chapters_category || '',
        chapters_sort: category?.chapters_sort || 0
      };
    });
    
    // 按章节chapters_sort排序，再按视频chapter_number排序
    const sortedChapters = chaptersWithCategory.sort((a, b) => {
      if (a.chapters_sort !== b.chapters_sort) {
        return a.chapters_sort - b.chapters_sort;
      }
      return (a.chapter_number || 0) - (b.chapter_number || 0);
    });

    // 返回章节数据和章节分类信息
    return NextResponse.json({
      chapters: sortedChapters || [],
      categories: categoryData || []
    });
  } catch (error) {
    console.error('服务器错误:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

//添加章节类别接口
// 定义添加章节分类类型
interface AddCategory {
  chapter_group: string;
}
// 章节分类和视频章节的添加逻辑已合并到POST函数中



// 定义添加视频课程类型
interface AddChapter {
  title: string;
  category_id: string;
  chapter_number: number;
  description: string;
  cover_image_url?: string;
  video_url?: string;
  chapter_group: string;
  type?: string; // 用于区分章节分类和视频章节
  transcoding_status: string; // 转码状态
  transcoding_task_id: string; // 转码任务ID
}

// 根据课程ID添加数据接口（支持章节分类）
export async function POST(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  try {
    // 直接使用await解析params
    const resolvedParams = await params;
    const courseId = resolvedParams.courseId as string;
    // 验证courseId参数
    if (!courseId || typeof courseId !== 'string') {
      return NextResponse.json({ error: '无效的课程ID' }, { status: 400 });
    }

    
    // 解析请求体 - 只解析一次
    const requestBody = await request.json().catch(() => ({}));
    
    // 检查是否为添加章节分类的请求
    if (requestBody.type === 'category') {
      // 执行章节分类添加逻辑
      const { chapter_group } = requestBody;
      
      // 验证添加章节分类数据：章节分类名称不能为空
      if (!chapter_group) {
        return NextResponse.json({ error: '章节分类名称不能为空' }, { status: 400 });
      }
      // 验证添加章节分类数据：章节分类名称不能超过50个字符
      if (chapter_group.length > 50) {
        return NextResponse.json({ error: '章节分类名称不能超过50个字符' }, { status: 400 });
      }
      
      // 验证通过后，添加课程所属章节分类视频，目标表是chapters_category
      const supabase = getSupabaseServiceClient();
      //console.log('添加章节分类数据:', { chapter_group, courseId });
      
      // 首先验证课程ID是否存在
      const { data: courseExists, error: courseCheckError } = await supabase
        .from('courses')
        .select('id, course_id')
        .or(`id.eq.${courseId},course_id.eq.${courseId}`)
        .maybeSingle();
      
      if (courseCheckError || !courseExists) {
        return NextResponse.json({ error: '课程不存在或课程ID无效' }, { status: 400 });
      }
      
      // 使用正确的课程ID（优先使用course_id，如果存在）
      const actualCourseId = courseExists.course_id || courseExists.id;
      
      // 检查是否已存在相同名称的章节分类
      // 根据错误日志，数据库表只有 chapters_category 列，没有 chapter_group 列
      const { data: existingCategory, error: existingErr } = await supabase
        .from('chapters_category')
        .select('*')
        .eq('course_id', actualCourseId)
        .eq('chapters_category', chapter_group)
        .maybeSingle();
      
      // 处理查询错误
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
        .eq('course_id', actualCourseId)
        .order('chapters_sort', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (maxSortError) {
        console.error('查询最大排序值失败:', maxSortError);
        return NextResponse.json({ error: '查询最大排序值失败' }, { status: 500 });
      }
      
      // 计算新的排序值：最大排序值 + 1，如果没有则为1
      const newSort = maxSortData ? (maxSortData.chapters_sort || 0) + 1 : 1;
      
      // 直接写入 chapters_category 列（数据库表只有这个列），使用自动计算的排序值
      const { data: categoryData, error: categoryError } = await supabase
        .from('chapters_category')
        .insert([{ 
          chapters_category: chapter_group, 
          course_id: actualCourseId,
          chapters_sort: newSort
        }])
        .select('*')
        .single();
      
      // 处理插入错误
      if (categoryError) {
        console.error('添加章节分类失败:', categoryError);
        // 检查是否为外键约束错误
        if (categoryError.code === '23503') {
          return NextResponse.json({ error: '课程不存在或课程ID无效' }, { status: 400 });
        }
        return NextResponse.json({ error: '添加章节分类失败' }, { status: 500 });
      }
      // 返回章节分类数据
      return NextResponse.json({
        category: categoryData
      });
    }
    
    // 以下是原有视频章节添加逻辑
    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 获取Supabase客户端
    const supabase = getSupabaseServiceClient();

    // 先验证课程是否存在
    const { data: courseData, error: courseError } = await supabase
      .from('courses')
      .select('user_id, id, course_id')
      .or(`id.eq.${courseId},course_id.eq.${courseId}`)
      .maybeSingle();
    
    if (courseError || !courseData) {
      console.error('课程不存在:', courseError);
      return NextResponse.json({ error: '课程不存在' }, { status: 404 });
    }
    
    // 使用正确的课程ID
    const actualCourseId = courseData.course_id || courseData.id;

    // 检查课程是否属于当前用户
    if (courseData.user_id !== sessionUser.userId) {
      return NextResponse.json({ error: '无权访问该课程' }, { status: 403 });
    }

    // 使用之前解析的requestBody作为addChapter数据
    const addChapter: AddChapter = {
      title: requestBody.title || '',
      category_id: requestBody.category_id || null,
      chapter_number: requestBody.chapter_number || 0,
      description: requestBody.description || '',
      cover_image_url: requestBody.cover_image_url || '',
      video_url: requestBody.video_url || '',
      chapter_group: requestBody.chapter_group || '',
      transcoding_status: requestBody.transcoding_status || 'PENDING',
      transcoding_task_id: requestBody.transcoding_task_id || ''
    };
    // 验证添加章节数据：标题不能为空
    if (!addChapter.title) {
      return NextResponse.json({ error: '视频标题不能为空' }, { status: 400 });
    }
   // 获取课程标题作为class_name
    const { data: courseTitleData } = await supabase
      .from('courses')
      .select('title')
      .or(`id.eq.${actualCourseId},course_id.eq.${actualCourseId}`)
      .maybeSingle();
    
    // 验证通过后，添加课程所属章节视频，目标表是course_chapters，
    const { data: chapterData, error: chapterError } = await supabase
      .from('course_chapters')
      .insert({
        ...(requestBody.uploadChapterId ? { id: requestBody.uploadChapterId } : {}),
        course_id: actualCourseId,
        title: addChapter.title,
        category_id: addChapter.category_id,
        chapter_number: addChapter.chapter_number,
        description: addChapter.description,
        cover_image_url: addChapter.cover_image_url,
        video_url: addChapter.video_url,
        chapter_group: addChapter.chapter_group,
        class_name: courseTitleData?.title || '未命名课程',
        user_id: sessionUser.userId,
        transcoding_status: addChapter.transcoding_status,
        transcoding_task_id: addChapter.transcoding_task_id
      })
      .select('*')
      .single();

      // 首次保存的响应可能在传输途中丢失。只确认同一用户、课程和媒体的原章节。
      if (chapterError?.code === '23505' && requestBody.uploadChapterId && addChapter.transcoding_task_id) {
        const { data: saved } = await supabase.from('course_chapters')
          .select('*')
          .eq('id', requestBody.uploadChapterId)
          .eq('course_id', actualCourseId)
          .eq('user_id', sessionUser.userId)
          .eq('transcoding_task_id', addChapter.transcoding_task_id)
          .maybeSingle();
        if (saved) return NextResponse.json({ chapter: saved });
      }
      if (chapterError) {
        console.error('添加视频失败:', chapterError);
        return NextResponse.json({ error: '添加视频失败' }, { status: 500 });
      }
      // 返回添加的视频数据
      return NextResponse.json({ chapter: chapterData });

  } catch (error) {
    console.error('服务器错误:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
