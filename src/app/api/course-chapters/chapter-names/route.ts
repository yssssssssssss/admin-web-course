import {getSessionUser} from '@/lib/server-session'
import { NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get('user_id');
  
  const session = await getSessionUser()
  if (!session) return NextResponse.json({error: '请先登录'}, {status: 401})
  if (userId !== session.userId) return NextResponse.json({error: '无权访问'}, {status: 403})
  // 验证参数
  if (!userId) {
    return NextResponse.json({ error: '缺少必要的用户ID参数' }, { status: 400 });
  }
  
  try {
    const supabase = getSupabaseServiceClient();
    
    // 直接从course_chapters表获取当前用户的所有章节名称，并去重
    // 使用所有者ID来过滤章节
    const { data: chapters, error: chaptersError } = await supabase
      .from('course_chapters')
      .select('chapter_group').eq('user_id', session.userId)
      .neq('chapter_group', null)
      .neq('chapter_group', '');
    
    if (chaptersError) {
      console.error('查询章节数据失败:', chaptersError);
      throw chaptersError;
    }
    
    console.log('查询到的原始章节数据:', chapters);
    
    // 去重并返回
    const uniqueChapterNames = Array.from(new Set(
      chapters
        .filter(chapter => chapter.chapter_group)
        .map(chapter => chapter.chapter_group as string)
    ));
    
    console.log('去重后的章节名称:', uniqueChapterNames);
    return NextResponse.json(uniqueChapterNames.sort());
  } catch (error) {
    console.error('获取章节名称列表失败:', error);
    // 即使出错也返回空数组，避免前端白屏
    return NextResponse.json([], { status: 200 });
  }
}