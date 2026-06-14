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
    
    // Commit upload
    const payload: any = {
      VodSessionKey: vodSessionKey,
    };
    
    if (process.env.TENCENT_SUB_APP_ID) {
      payload.SubAppId = Number(process.env.TENCENT_SUB_APP_ID);
    }
    
    const result = await client.CommitUpload(payload);
    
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
