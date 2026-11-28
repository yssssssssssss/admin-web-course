import { courseAccess } from '@/lib/course-access'
import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/supabase'
import { getSessionUser } from '@/lib/server-session'

// 定义用户数据类型
interface User {
  user_id: string;
  user_name: string;
  phone?: string;
  email?: string;
  avatar_url?: string;
  create_time: string;
  authorized_courses_count?: number;
  hasPermission?: boolean;
  authorizationInfo?: {
    status: 'active' | 'expired' | 'revoked';
    start_date: string | null;
    end_date: string | null;
  };
}

export async function GET(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  try {
    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 解析params Promise
    const resolvedParams = await params;
    const courseId = resolvedParams.courseId;
    if (!courseId) {
      return NextResponse.json({ error: '缺少课程ID' }, { status: 400 });
    }

    // 使用服务端 Supabase 客户端
    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient();

    // 查询课程下的用户数据
    // 使用正确的表名 course_authorizations
    const { data: authorizationData, error: authorizationError } = await supabase
      .from('course_authorizations')
      .select('user_id, status, start_date, end_date, user:users!inner(user_id,user_name,phone,avatar_url,app_id)')
      .eq('user.app_id', sessionUser.wechatAppId || '')
      .eq('course_id', courseId);

    if (authorizationError) {
      console.error('查询授权记录失败:', authorizationError);
      // 如果授权表不存在或查询失败，返回空数组
      return NextResponse.json([]);
    }

    // 格式化用户数据
    const users: User[] = authorizationData.map(item => {
      // 检查 user 是否是数组，如果是则取第一个元素
      const user = Array.isArray(item.user) ? item.user[0] : item.user;
      return {
        user_id: user.user_id,
        user_name: user.user_name || '未知用户',
        phone: user.phone || '',
        email: '', // 数据库中没有 email 字段
        avatar_url: user.avatar_url,
        create_time: new Date().toISOString(), // 数据库中没有 created_at 字段
        authorized_courses_count: 0, // 这里可以根据实际情况计算
        hasPermission: item.status === 'active',
        authorizationInfo: {
          status: item.status as 'active' | 'expired' | 'revoked',
          start_date: item.start_date,
          end_date: item.end_date
        }
      };
    });

    return NextResponse.json(users);
  } catch (error) {
    console.error('获取课程用户失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  try {
    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 解析params Promise
    const resolvedParams = await params;
    const courseId = resolvedParams.courseId;
    if (!courseId) {
      return NextResponse.json({ error: '缺少课程ID' }, { status: 400 });
    }

    // 解析请求体
    const body = await request.json();
    const { user_id, user_name, phone, email } = body;
    if (!user_id) {
      return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
    }

    // 使用服务端 Supabase 客户端
    const access = await courseAccess(courseId)
    if (access.error) return access.error
    const supabase = getSupabaseServiceClient();

    // 检查用户是否已存在于课程中
    const {data: student} = await supabase.from('users').select('app_id').eq('user_id', user_id).maybeSingle()
    if (!student?.app_id || student.app_id !== sessionUser.wechatAppId) {
      return NextResponse.json({error: '无法授权其他小程序的学员'}, {status: 403})
    }
    const { data: existingUser, error: checkError } = await supabase
      .from('course_authorizations')
      .select('id')
      .eq('course_id', courseId)
      .eq('user_id', user_id)
      .single();

    if (checkError && checkError.code !== 'PGRST116') {
      // PGRST116 是未找到记录的错误码，这是我们期望的情况
      console.error('检查用户是否已存在失败:', checkError);
      return NextResponse.json({ error: '检查用户失败' }, { status: 500 });
    }

    if (existingUser) {
      return NextResponse.json({ error: '用户已存在于该课程中' }, { status: 400 });
    }

    // 添加用户到课程，初始状态为未授权
    const { data: newAuthorization, error: insertError } = await supabase
      .from('course_authorizations')
      .insert({
        course_id: courseId,
        user_id: user_id,
        status: 'revoked', // 初始状态为未授权
        start_date: null,
        end_date: null
      })
      .select('*')
      .single();

    if (insertError) {
      console.error('添加用户到课程失败:', insertError);
      return NextResponse.json({ error: '添加用户失败' }, { status: 500 });
    }

    // 获取完整的用户信息
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('user_id, user_name, phone, avatar_url')
      .eq('user_id', user_id)
      .single();

    if (userError) {
      console.error('获取用户信息失败:', userError);
      return NextResponse.json({ error: '获取用户信息失败' }, { status: 500 });
    }

    // 格式化返回数据
    const formattedUser: User = {
      user_id: userData.user_id,
      user_name: userData.user_name || '未知用户',
      phone: userData.phone || '',
      email: '', // 数据库中没有 email 字段
      avatar_url: userData.avatar_url,
      create_time: new Date().toISOString(), // 数据库中没有 created_at 字段，使用当前时间
      authorized_courses_count: 0,
      hasPermission: false,
      authorizationInfo: {
        status: newAuthorization.status as 'active' | 'expired' | 'revoked',
        start_date: newAuthorization.start_date,
        end_date: newAuthorization.end_date
      }
    };

    return NextResponse.json(formattedUser, { status: 201 });
  } catch (error) {
    console.error('添加用户到课程失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
