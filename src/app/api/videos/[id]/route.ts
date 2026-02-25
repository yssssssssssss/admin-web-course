import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server-session';
import { getSupabaseServiceClient } from '@/lib/supabase';

export async function PUT(request: Request) {
  try {
    // 验证用户会话
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // 从URL中提取课程ID
    const url = new URL(request.url);
    const pathParts = url.pathname.split('/');
    const id = pathParts[pathParts.length - 1];
    
    if (!id) {
      return NextResponse.json({ error: '缺少 id' }, { status: 400 });
    }
    
    // 解析请求体
    const body = await request.json();
    
    // 验证必需字段
    if (!body.title) {
      return NextResponse.json({ error: '请提供课程标题' }, { status: 400 });
    }
    
    // 更新数据库
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from('courses')
      .update({
        title: body.title,
        description: body.description ?? '',
        cover_image: body.coverImage ?? ''
        // 移除updated_at字段更新，因为数据库表中不存在该列
      })
      .eq('course_id', id)
      .select('*')
      .single();

    if (error) {
      console.error('更新课程失败:', error);
      return NextResponse.json({ error: '更新课程失败', details: error.message }, { status: 500 });
    }
    
    // 同步更新相关章节的class_name字段
    const { error: chapterError } = await supabase
      .from('course_chapters')
      .update({ class_name: body.title })
      .eq('course_id', id);
    
    if (chapterError) {
      console.error('更新章节名称失败:', chapterError);
      // 这里不返回错误，因为主课程更新已经成功
    }
    
    return NextResponse.json({ course: data });
  } catch (error) {
    console.error('服务器错误:', error);
    return NextResponse.json({ error: '服务器内部错误' }, { status: 500 });
  }
}