import { getSupabasePublicClient, getSupabaseServiceClient } from '../supabase';
import { CourseChapter } from '@/types/catalog';

// 章节分类信息类型
export type ChapterCategory = {
  chapters_category: string;
  chapters_sort: number;
};

// 扩展章节类型以包含所有需要的字段
export type FullChapter = CourseChapter & {
  description?: string | null;
  cover_image_url?: string | null;
  video_url?: string | null;
  class_name?: string | null;
  chapter_number?: number | null;
  // 章节分类信息
  chapters_category?: {
    chapters_category: string;
    chapters_sort: number;
  }[];
};

/**
 * 通过课程ID获取所有章节
 * @param courseId 课程ID
 * @returns 章节列表
 */
export const getChaptersByCourseId = async (courseId: string): Promise<FullChapter[]> => {
  const supabase = getSupabasePublicClient();
  
  try {
    // 先查询章节分类信息
    const { data: categoryData, error: categoryError } = await supabase
      .from('chapters_category')
      .select('*')
      .eq('course_id', courseId)
      .order('chapters_sort', { ascending: true });
    
    if (categoryError) {
      console.error('查询章节分类失败:', categoryError);
      throw new Error('查询章节分类失败');
    }
    
    // 再查询章节数据
    const { data: chaptersData, error: chaptersError } = await supabase
      .from('course_chapters')
      .select(`
        id, course_id, title, created_at, description, cover_image_url, video_url, class_name, 
        chapter_number, category_id
      `)
      .eq('course_id', courseId);
    
    if (chaptersError) {
      console.error('获取章节列表失败:', chaptersError);
      throw new Error('获取章节列表失败');
    }
    
    // 将章节分类信息合并到章节数据中
    const chaptersWithCategory = chaptersData.map(chapter => {
      // 找到对应的章节分类
      const category = categoryData.find(cat => cat.id === chapter.category_id);
      return {
        ...chapter,
        chapters_category: category ? [{ 
          chapters_category: category.chapters_category, 
          chapters_sort: category.chapters_sort 
        }] : [],
        // 直接添加章节分类名称和排序，方便使用
        chapters_category_name: category?.chapters_category || '',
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
    
    return sortedChapters as FullChapter[];
  } catch (error) {
    console.error('查询章节出错:', error);
    throw error;
  }
};

/**
 * 获取单个章节详情
 * @param chapterId 章节ID
 * @returns 章节详情
 */
export const getChapterById = async (chapterId: string): Promise<FullChapter | null> => {
  const supabase = getSupabasePublicClient();
  
  try {
    const { data, error } = await supabase
      .from('course_chapters')
      .select('*')
      .eq('id', chapterId)
      .single();
    
    if (error) {
      if (error.code === 'PGRST116') { // 记录不存在
        return null;
      }
      throw new Error('获取章节详情失败');
    }
    
    return data as FullChapter;
  } catch (error) {
    console.error('查询章节详情出错:', error);
    throw error;
  }
};

/**
 * 更新章节信息
 * @param chapterId 章节ID
 * @param chapterData 章节数据
 * @returns 更新后的章节
 */
export const updateChapter = async (chapterId: string, chapterData: Partial<FullChapter>): Promise<FullChapter> => {
  const supabase = getSupabaseServiceClient();
  
  try {
    // 验证必填字段
    if (chapterData.title && !chapterData.title.trim()) {
      throw new Error('章节标题不能为空');
    }
    
    if (chapterData.video_url && !chapterData.video_url.trim()) {
      throw new Error('视频URL不能为空');
    }
    
    if (chapterData.class_name && !chapterData.class_name.trim()) {
      throw new Error('班级名称不能为空');
    }
    
    if (chapterData.chapter_number !== undefined && chapterData.chapter_number !== null && (isNaN(chapterData.chapter_number) || chapterData.chapter_number <= 0)) {
      throw new Error('章节编号必须是正数');
    }
    
    // 执行更新
    const { data, error } = await supabase
      .from('course_chapters')
      .update(chapterData)
      .eq('id', chapterId)
      .select(`
        id, course_id, title, created_at, description, cover_image_url, video_url, class_name, 
        chapter_number, category_id,
        chapters_category:chapters_category!inner (
          chapters_category, chapters_sort
        )
      `)
      .single();
    
    if (error) {
      console.error('更新章节失败:', error);
      throw new Error('更新章节失败');
    }
    
    return data as FullChapter;
  } catch (error) {
    console.error('更新章节出错:', error);
    throw error;
  }
};

/**
 * 创建新章节
 * @param courseId 课程ID
 * @param chapterData 章节数据
 * @returns 创建的章节
 */
export const createChapter = async (courseId: string, chapterData: Omit<FullChapter, 'id' | 'course_id' | 'created_at'>): Promise<FullChapter> => {
  const supabase = getSupabaseServiceClient();
  
  try {
    // 验证必填字段
    if (!chapterData.title || !chapterData.title.trim()) {
      throw new Error('视频标题不能为空');
    }
    
    if (!chapterData.video_url || !chapterData.video_url.trim()) {
      throw new Error('视频URL不能为空');
    }
    
    if (!chapterData.class_name || !chapterData.class_name.trim()) {
      throw new Error('课程名称不能为空');
    }
    
    if (!chapterData.category_id) {
      throw new Error('章节分类ID不能为空');
    }
    
    if (chapterData.chapter_number !== undefined && chapterData.chapter_number !== null && (isNaN(chapterData.chapter_number) || chapterData.chapter_number <= 0)) {
      throw new Error('章节编号必须是正数');
    }
    
    // 执行创建
    const { data, error } = await supabase
      .from('course_chapters')
      .insert({
        ...chapterData,
        course_id: courseId
      })
      .select(`
        id, course_id, title, created_at, description, cover_image_url, video_url, class_name, 
        chapter_number, category_id,
        chapters_category:chapters_category!inner (
          chapters_category, chapters_sort
        )
      `)
      .single();
    
    if (error) {
      console.error('创建章节失败:', error);
      throw new Error('创建章节失败');
    }
    
    return data as FullChapter;
  } catch (error) {
    console.error('创建章节出错:', error);
    throw error;
  }
};

/**
 * 删除章节
 * @param chapterId 章节ID
 * @returns 是否删除成功
 */
export const deleteChapter = async (chapterId: string): Promise<boolean> => {
  const supabase = getSupabaseServiceClient();
  
  try {
    const { error } = await supabase
      .from('course_chapters')
      .delete()
      .eq('id', chapterId);
    
    if (error) {
      console.error('删除章节失败:', error);
      throw new Error('删除章节失败');
    }
    
    return true;
  } catch (error) {
    console.error('删除章节出错:', error);
    throw error;
  }
};
