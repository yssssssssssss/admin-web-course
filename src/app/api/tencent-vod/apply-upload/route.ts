import { NextRequest, NextResponse } from 'next/server';
import * as tencentcloud from 'tencentcloud-sdk-nodejs';

// Server-side only - handles secure Tencent Cloud VOD ApplyUpload operation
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
    const { mediaName, mediaType, coverType, sessionContext, sessionId, procedure } = body;
    
    // Apply for upload
    const result = await client.ApplyUpload({
      MediaName: mediaName || `upload-${Date.now()}`,
      MediaType: mediaType || 'mp4',
      CoverType: coverType,
      Procedure: procedure, // 只在明确指定procedure时使用转码任务流
      SessionContext: sessionContext,
    });
    
    // 创建响应数据对象，包含所有结果属性和SubAppId（如果有的话）
    const responseData = {
      ...result,
      ...(process.env.TENCENT_SUB_APP_ID ? { SubAppId: Number(process.env.TENCENT_SUB_APP_ID) } : {})
    };
    
    return NextResponse.json({
      success: true,
      data: responseData,
    });
    
  } catch (error) {
    console.error('ApplyUpload API error:', error);
    return NextResponse.json(
      { 
        success: false, 
        message: error instanceof Error ? error.message : '服务器内部错误'
      },
      { status: 500 }
    );
  }
}
