import {courseAccess} from '@/lib/course-access'
import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { getSessionUser } from '@/lib/server-session'

export async function PUT(request: Request, { params }: { params: Promise<{ courseId: string; userId: string }> }) {
  try {
    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 解析params Promise
    const resolvedParams = await params;
    const courseId = resolvedParams.courseId;
    const userId = resolvedParams.userId;
    
    if (!courseId || !userId) {
      return NextResponse.json({ error: '缺少课程ID或用户ID' }, { status: 400 });
    }

    // 解析请求体
    const body = await request.json();
    const { status, start_date, end_date } = body;
    
    if (!status) {
      return NextResponse.json({ error: '缺少状态参数' }, { status: 400 });
    }

    // 使用服务端 Supabase 客户端
    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient();

    // 更新授权状态
    const { data: updatedAuthorization, error: updateError } = await supabase
      .from('course_authorizations')
      .update({
        status,
        start_date,
        end_date
      })
      .eq('course_id', courseId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (updateError) {
      console.error('更新授权状态失败:', updateError);
      return NextResponse.json({ error: '更新授权状态失败' }, { status: 500 });
    }

    return NextResponse.json(updatedAuthorization);
  } catch (error) {
    console.error('更新授权状态失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ courseId: string; userId: string }> }) {
  try {
    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 解析params Promise
    const resolvedParams = await params;
    const courseId = resolvedParams.courseId;
    const userId = resolvedParams.userId;
    
    if (!courseId || !userId) {
      return NextResponse.json({ error: '缺少课程ID或用户ID' }, { status: 400 });
    }

    // 使用服务端 Supabase 客户端
    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient();

    // 删除授权记录
    const { error: deleteError } = await supabase
      .from('course_authorizations')
      .delete()
      .eq('course_id', courseId)
      .eq('user_id', userId);

    if (deleteError) {
      console.error('删除授权记录失败:', deleteError);
      return NextResponse.json({ error: '删除授权记录失败' }, { status: 500 });
    }

    return NextResponse.json({ message: '授权记录已成功删除' });
  } catch (error) {
    console.error('删除授权记录失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
