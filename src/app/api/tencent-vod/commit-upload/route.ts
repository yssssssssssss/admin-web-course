import {courseAccess} from '@/lib/course-access'
import {getSupabaseServiceClient} from '@/lib/supabase'
import {getSessionUser} from '@/lib/server-session'
import {createHash} from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server';
import * as tencentcloud from 'tencentcloud-sdk-nodejs';

// Server-side only - handles secure Tencent Cloud VOD CommitUpload operation
export async function POST(request: NextRequest) {
  try {
    const secretId = process.env.TENCENT_SECRET_ID;
    const secretKey = process.env.TENCENT_SECRET_KEY;
    if (!secretId || !secretKey) {
      return NextResponse.json({ success: false, message: "服务器未配置腾讯云密钥" }, { status: 500 });
    }

    // Initialize Tencent Cloud VOD client
    const { vod } = tencentcloud;
    const VodClient = vod.v20180717.Client;
    
    const client = new VodClient({
      credential: {
        secretId,
        secretKey,
      },
      region: process.env.TENCENT_REGION || 'ap-guangzhou',
      profile: {
        httpProfile: {
          endpoint: 'vod.tencentcloudapi.com',
        },
      },
    });
    
    // Parse request body
    const body = await request.json();
    const { vodSessionKey } = body;
    
    if (!vodSessionKey) {
      return NextResponse.json(
        { success: false, message: '缺少必要参数 vodSessionKey' },
        { status: 400 }
      );
    }
    
    const session = await getSessionUser()
    if (!session) return NextResponse.json({error: '请先登录'}, {status: 401})
    const db = getSupabaseServiceClient()
    const {data: record} = await db.from('vod_uploads').select('course_id,id').eq('user_id', session.userId)
      .eq('session_hash', createHash('sha256').update(vodSessionKey).digest('hex')).maybeSingle()
    if (!record) return NextResponse.json({error: '上传会话无效'}, {status: 404})
    const access = await courseAccess(record.course_id)
    if (access.error) return access.error
    // Commit upload
    const payload: Parameters<typeof client.CommitUpload>[0] = {
      VodSessionKey: vodSessionKey,
    };
    
    if (process.env.TENCENT_SUB_APP_ID) {
      payload.SubAppId = Number(process.env.TENCENT_SUB_APP_ID);
    }
    
    const result = await client.CommitUpload(payload);
    
    const {error} = await db.from('vod_uploads').update({file_id: result.FileId, media_url: result.MediaUrl}).eq('id', record.id)
    if (error) return NextResponse.json({error: '视频状态尚未同步'}, {status: 503})
    return NextResponse.json({
      success: true,
      data: result,
    });
    
  } catch (error) {
    console.error('CommitUpload API error:', error);
    return NextResponse.json(
      { 
        success: false, 
        message: error instanceof Error ? error.message : '服务器内部错误'
      },
      { status: 500 }
    );
  }
}
