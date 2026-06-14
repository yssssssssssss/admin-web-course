import { NextRequest, NextResponse } from 'next/server';
import COS from 'cos-nodejs-sdk-v5';
import crypto from 'crypto';

export const runtime = 'nodejs';

const getCosClient = () => {
  const secretId = process.env.TENCENT_SECRET_ID || '';
  const secretKey = process.env.TENCENT_SECRET_KEY || '';
  if (!secretId || !secretKey) {
    throw new Error('COS 凭据未配置');
  }
  return new COS({ SecretId: secretId, SecretKey: secretKey });
};

export async function POST(request: NextRequest) {
  try {
    console.log('===== 封面上传API被调用 =====');

    // 获取配置（优先读取带有 TENCENT_ 前缀的变量，兼容 COS_ 前缀）
    const bucket = process.env.TENCENT_COS_BUCKET || process.env.COS_BUCKET || '';
    const region = process.env.TENCENT_COS_REGION || process.env.COS_REGION || '';

    if (!bucket || !region) {
      console.error('缺少 TENCENT_COS_BUCKET 或 COS_BUCKET 等环境变量');
      return NextResponse.json(
        { success: false, message: '服务器配置错误，缺失存储桶或地域配置' },
        { status: 500 }
      );
    }

    // 解析表单数据
    const formData = await request.formData();
    const coverFile = formData.get('cover') as File;

    if (!coverFile) {
      console.log('错误: 未收到文件');
      return NextResponse.json(
        { success: false, message: '请选择封面图片' },
        { status: 400 }
      );
    }

    console.log('收到文件:', coverFile.name, '大小:', coverFile.size, 'bytes', '类型:', coverFile.type);

    // 准备上传参数
    const name = coverFile.name || 'cover.jpg';
    const key = `covers/${Date.now()}-${name}`;
    const type = coverFile.type || 'image/jpeg';

    // 转换文件为Buffer
    const buf = Buffer.from(await coverFile.arrayBuffer());

    // 创建COS客户端并上传文件
    console.log('开始上传文件到COS...');
    const cos = getCosClient();
    const result = await new Promise<any>((resolve, reject) => {
      cos.putObject(
        {
          Bucket: bucket,
          Region: region,
          Key: key,
          Body: buf,
          ContentType: type,
          ContentLength: buf.length,
          Headers: { 'x-cos-acl': 'public-read' },
        },
        (err, data) => {
          if (err) {
            console.error('COS上传失败:', err);
            reject(err);
          } else {
            console.log('COS上传成功:', data);
            resolve(data);
          }
        }
      );
    });

    // 构建封面URL
    const coverUrl = `https://${bucket}.cos.${region}.myqcloud.com/${key}`;
    const fileId = 'cover-' + crypto.randomUUID(); // 生成一个唯一的文件ID

    console.log('封面上传成功，URL:', coverUrl, 'FileId:', fileId);

    // 返回成功响应，保持与原有接口相同的格式
    return NextResponse.json({
      success: true,
      message: '封面上传成功',
      data: {
        coverUrl: coverUrl,
        fileId: fileId,
      },
    });

  } catch (error) {
    console.error('上传处理错误:', error);
    return NextResponse.json(
      {
        success: false,
        message: '封面上传失败: ' + (error instanceof Error ? error.message : '未知错误')
      },
      { status: 500 }
    );
  }
}
