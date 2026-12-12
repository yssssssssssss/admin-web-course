import {mediaAccess} from '@/lib/vod-access'
import { NextRequest, NextResponse } from 'next/server';
import * as tencentcloud from 'tencentcloud-sdk-nodejs';

// Server-side only - handles secure Tencent Cloud VOD DescribeMediaInfos operation
export async function GET(request: NextRequest) {
  try {
    // Get fileIds from query parameters
    const fileIdsParam = request.nextUrl.searchParams.get('fileIds');
    
    if (!fileIdsParam) {
      return NextResponse.json(
        { success: false, message: '缺少必要参数 fileIds' },
        { status: 400 }
      );
    }
    
    const fileIds = fileIdsParam.split(',');
    
    if (!fileIds.length) {
      return NextResponse.json(
        { success: false, message: 'fileIds 参数格式错误' },
        { status: 400 }
      );
    }

    for (const id of fileIds) {
      const access = await mediaAccess(id)
      if (access.error) return access.error
    }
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
    
    // Call DescribeMediaInfos
    const payload: Parameters<typeof client.DescribeMediaInfos>[0] = {
      FileIds: fileIds,
    };
    
    if (process.env.TENCENT_SUB_APP_ID) {
      payload.SubAppId = Number(process.env.TENCENT_SUB_APP_ID);
    }
    
    const result = await client.DescribeMediaInfos(payload);
    
    return NextResponse.json({
      success: true,
      data: result,
    });
    
  } catch (error) {
    console.error('DescribeMediaInfos API error:', error);
    return NextResponse.json(
      { 
        success: false, 
        message: error instanceof Error ? error.message : '服务器内部错误'
      },
      { status: 500 }
    );
  }
}
