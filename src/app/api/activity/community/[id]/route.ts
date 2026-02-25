import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/server-session';

// 处理 GET 请求，获取活动详情
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // 验证用户身份
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: '未授权访问' }, { status: 401 });
    }

    // 获取活动ID
    const { id: activityId } = await params;

    if (!activityId) {
      return NextResponse.json({ error: '缺少活动ID' }, { status: 400 });
    }

    // 获取Supabase客户端
    const supabase = getSupabaseServiceClient();

    // 查询活动详情
    const { data, error } = await supabase
      .from('community')
      .select('*')
      .eq('activite_id', activityId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // 未找到记录，返回空对象
        return NextResponse.json({ html: '', delta: '' }, { status: 200 });
      }
      throw new Error(`查询活动详情失败: ${error.message}`);
    }

    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error('获取活动详情失败:', error);
    return NextResponse.json({ error: '获取活动详情失败' }, { status: 500 });
  }
}
