import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';

// GET方法已移至[id]路由处理

export async function POST(request: NextRequest) {
  console.log('=== 开始处理活动详情保存请求 ===');
  
  try {
    // 从请求体中获取数据
    let requestBody;
    try {
      requestBody = await request.json();
      console.log('解析请求体成功:', requestBody);
    } catch (error) {
      console.error('解析请求体失败:', error);
      return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
    }
    
    const { activite_id, html, delta } = requestBody;

    // 增强参数验证
    console.log('开始参数验证');
    if (!activite_id || typeof activite_id !== 'string') {
      console.error('无效的活动ID:', activite_id);
      return NextResponse.json({ error: '无效的活动ID' }, { status: 400 });
    }
    
    // 验证html和delta的类型
    const safeHtml = typeof html === 'string' ? html : '';
    const safeDelta = typeof delta === 'string' ? delta : '';
    
    console.log('参数验证通过:', {
      activite_id,
      htmlLength: safeHtml.length,
      deltaLength: safeDelta.length
    });

    // 获取Supabase客户端
    console.log('获取Supabase客户端');
    const supabase = getSupabaseServiceClient();
    
    if (!supabase) {
      console.error('获取Supabase客户端失败');
      return NextResponse.json({ error: '数据库连接失败' }, { status: 500 });
    }

    // 查询是否已存在活动详情
    console.log('查询是否已存在活动详情:', activite_id);
    let existingData = null;
    try {
      const { data, error } = await supabase
        .from('community')
        .select('id')
        .eq('activite_id', activite_id)
        .single();
      
      if (error) {
        if (error.code === 'PGRST116') {
          console.log('未找到现有活动详情');
        } else {
          console.error('查询现有活动详情失败:', error);
          return NextResponse.json({ error: '查询活动详情失败' }, { status: 500 });
        }
      } else {
        existingData = data;
        console.log('找到现有活动详情:', existingData.id);
      }
    } catch (queryError) {
      console.error('查询数据库时发生异常:', queryError);
      return NextResponse.json({ error: '数据库查询失败' }, { status: 500 });
    }

    let result;

    if (existingData) {
      // 更新已存在的活动详情
      console.log('更新已存在的活动详情:', existingData.id);
      try {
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
          console.error('更新活动详情失败:', updateError);
          return NextResponse.json({ error: '更新活动详情失败' }, { status: 500 });
        }

        console.log('更新活动详情成功:', updateData);
        result = updateData;
      } catch (updateException) {
        console.error('更新数据库时发生异常:', updateException);
        return NextResponse.json({ error: '更新数据库失败' }, { status: 500 });
      }
    } else {
      // 创建新的活动详情
      console.log('创建新的活动详情');
      try {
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
          console.error('创建活动详情失败:', insertError);
          return NextResponse.json({ error: '创建活动详情失败' }, { status: 500 });
        }

        console.log('创建活动详情成功:', insertData);
        result = insertData;
      } catch (insertException) {
        console.error('插入数据库时发生异常:', insertException);
        return NextResponse.json({ error: '插入数据库失败' }, { status: 500 });
      }
    }

    console.log('=== 活动详情保存请求处理完成 ===');
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error('保存活动详情时发生未捕获异常:', error);
    return NextResponse.json({ error: '保存活动详情失败' }, { status: 500 });
  }
}
