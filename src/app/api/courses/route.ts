import { NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/server-session';

// 定义课程数据类型
interface Course {
  course_id: string;
  title: string;
  description: string;
  created_at: string;
  owner_id: string;
  [key: string]: any;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const onshowParam = url.searchParams.get('onshow');
    const filterOnshow =
      typeof onshowParam === 'string' && ['true', '1', 'on', 'yes'].includes(onshowParam.toLowerCase());

    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 使用服务端 Supabase 客户端，避免匿名密钥的RLS限制
    const supabase = getSupabaseServiceClient();

    let data: any[] | null = null;
    let error: any = null;

    // 尝试按 user_id / owner_id 查询；如字段不存在或无数据，则回退为全量查询后服务端过滤
    const r1 = await supabase.from('courses').select('*').eq('user_id', sessionUser.userId).order('created_at', { ascending: false });
    data = r1.data as any[] | null;
    error = r1.error;

    if (error || !data || data.length === 0) {
      const r2 = await supabase.from('courses').select('*').eq('owner_id', sessionUser.userId).order('created_at', { ascending: false });
      data = r2.data as any[] | null;
      error = r2.error;
    }

    if (error || !data || data.length === 0) {
      const r3 = await supabase.from('courses').select('*').order('created_at', { ascending: false });
      data = r3.data as any[] | null;
      error = r3.error;

      if (error) {
        console.error('查询课程失败:', error);
        return NextResponse.json(
          {
            error: '查询课程失败',
            details: error.message || '未知错误',
          },
          { status: 500 },
        );
      }

      data = (data || []).filter((c: any) => c?.user_id === sessionUser.userId || c?.owner_id === sessionUser.userId);
    }
    
    // 确保data是数组
    data = data || [];
    
    // 确保返回的数据格式正确，为前端生成tab buttons做准备
    const formattedCourses = data.map((course) => {
      const rawOwnerId = typeof course?.user_id !== 'undefined' ? course.user_id : course.owner_id;
      const rawOnshow = typeof course?.onshow !== 'undefined' ? course.onshow : course.is_show;
      return {
        id: course.course_id,
        course_id: course.course_id,
        title: course.title || '未命名课程',
        description: course.description || '',
        created_at: course.created_at,
        owner_id: rawOwnerId,
        cover_image: course.cover_image || null,
        onshow: typeof rawOnshow === 'boolean' ? rawOnshow : !!rawOnshow,
      };
    });
    const result = filterOnshow ? formattedCourses.filter((c) => !!c.onshow) : formattedCourses;
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('服务器错误:', error);
    return NextResponse.json({ 
      error: '服务器错误',
      details: error.message || '未知错误',
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    }, { status: 500 });
  }
}
