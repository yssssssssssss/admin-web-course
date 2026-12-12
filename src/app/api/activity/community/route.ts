import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';

// GET方法已移至[id]路由处理

export async function POST(request: NextRequest) {
  try {
    let requestBody: { activite_id?: unknown; html?: unknown; delta?: unknown } | null;
    try {
      requestBody = await request.json();
    } catch {
      return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
    }

    const { activite_id, html, delta } = requestBody ?? {};
    if (!activite_id || typeof activite_id !== 'string') {
      return NextResponse.json({ error: '无效的活动ID' }, { status: 400 });
    }

    const safeHtml = typeof html === 'string' ? html : '';
    const safeDelta = typeof delta === 'string' ? delta : '';
    const supabase = getSupabaseServiceClient();

    const { data: existingData, error: queryError } = await supabase
      .from('community')
      .select('id')
      .eq('activite_id', activite_id)
      .maybeSingle();

    if (queryError) {
      return NextResponse.json({ error: '数据库查询失败' }, { status: 500 });
    }

    let result;
    if (existingData) {
      const { data: updateData, error: updateError } = await supabase
        .from('community')
        .update({
          html: safeHtml,
          delta: safeDelta,
          update_at: new Date().toISOString()
        })
        .eq('id', existingData.id)
        .select('*')
        .single();

      if (updateError) {
        return NextResponse.json({ error: '更新数据库失败' }, { status: 500 });
      }

      result = updateData;
    } else {
      const { data: insertData, error: insertError } = await supabase
        .from('community')
        .insert({
          activite_id,
          html: safeHtml,
          delta: safeDelta
        })
        .select('*')
        .single();

      if (insertError) {
        return NextResponse.json({ error: '插入数据库失败' }, { status: 500 });
      }

      result = insertData;
    }

    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json({ error: '保存活动详情失败' }, { status: 500 });
  }
}
