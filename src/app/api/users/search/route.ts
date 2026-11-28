import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { getSessionUser } from '@/lib/server-session'

// 定义搜索结果用户类型
interface SearchUser {
  user_id: string;
  user_name: string;
  phone: string;
  email?: string;
  avatar_url?: string;
}

export async function GET(request: Request) {
  try {
    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 获取搜索关键词
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword');
    if (!keyword || keyword.trim().length === 0) {
      return NextResponse.json([]);
    }

    // 使用服务端 Supabase 客户端
    const supabase = getSupabaseServiceClient();

    // 搜索用户 - 使用正确的字段名和单个查询
    const likePattern = JSON.stringify('%' + keyword.trim().slice(0, 100) + '%');
    
    // 使用正确的字段名查询用户
    let query = supabase
      .from('users')
      .select('user_id, user_name, phone, avatar_url')
      .or(`user_name.ilike.${likePattern},phone.ilike.${likePattern}`)
      .limit(10);
    // Older verified web sessions may omit the WeChat app id.
    const {data: account, error: scopeError} = await supabase.from('users').select('app_id')
      .eq('user_id', sessionUser.userId).maybeSingle();
    if (scopeError || !account) return NextResponse.json({error: '无法确认账号归属'}, {status: 403});
    if (!account.app_id) return NextResponse.json([]);
    query = query.eq('app_id', account.app_id);
    const {data: users, error} = await query;
    
    // 检查查询是否成功
    if (error) {
      console.error('搜索用户失败:', error);
      return NextResponse.json([]);
    }

    // 检查是否有结果
    if (!users || users.length === 0) {
      return NextResponse.json([]);
    }

    // 格式化用户数据 - 保持与前端兼容的格式
    const formattedUsers: SearchUser[] = users.map(user => ({
      user_id: user.user_id,
      user_name: user.user_name || '未知用户',
      phone: user.phone || '',
      avatar_url: user.avatar_url
    }));

    return NextResponse.json(formattedUsers);
  } catch (error) {
    console.error('搜索用户失败:', error);
    return NextResponse.json([]);
  }
}
