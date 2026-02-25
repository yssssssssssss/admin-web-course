import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * 通过视频标题查询腾讯云VOD FileId
 * @param title 视频标题
 * @returns 匹配到的FileId，如果没有匹配到则返回null
 */
async function searchMediaByTitle(title: string): Promise<string | null> {
  try {
    // 检查环境变量
    if (!process.env.TENCENT_SECRET_ID || !process.env.TENCENT_SECRET_KEY) {
      throw new Error('腾讯云凭据未配置');
    }

    // 构建SearchMedia API请求
    const https = require('https');
    const crypto = require('crypto');
    
    // 构建API请求
    const timestamp = Math.floor(Date.now() / 1000);
    const nonce = Math.floor(Math.random() * 1000000);
    const secretId = process.env.TENCENT_SECRET_ID!
    const secretKey = process.env.TENCENT_SECRET_KEY!
    
    // 确定API路径和参数
    const action = 'SearchMedia';
    const params: any = {
      Version: '2018-07-17',
      Region: 'ap-guangzhou',
      Timestamp: timestamp,
      Nonce: nonce,
      SecretId: secretId,
      Text: title,
      CateId: 0,
      PageNo: 1,
      PageSize: 10
    };
    
    params.Action = action;
    
    // 生成签名
    const paramStr = Object.keys(params)
      .sort()
      .map(key => `${key}=${encodeURIComponent(params[key])}`)
      .join('&');
    
    const signStr = `GETvod.tencentcloudapi.com/?${paramStr}`;
    const hmac = crypto.createHmac('sha1', secretKey);
    hmac.update(signStr);
    const signature = encodeURIComponent(hmac.digest('base64'));
    
    // 发送请求
    const result = await new Promise<any>((resolve, reject) => {
      const options = {
        hostname: 'vod.tencentcloudapi.com',
        path: `/?${paramStr}&Signature=${signature}`,
        method: 'GET'
      };
      
      const req = https.request(options, (res: any) => {
        let data = '';
        res.on('data', (chunk: any) => { data += chunk; });
        res.on('end', () => {
          try {
            // 检查HTTP状态码
            if (res.statusCode !== 200) {
              reject(new Error(`腾讯云API返回错误状态码: ${res.statusCode} - ${data}`));
              return;
            }
            
            const parsedData = JSON.parse(data);
            resolve(parsedData);
          } catch (e) {
            reject(new Error(`解析腾讯云API返回结果失败: ${String(e)} - ${data}`));
          }
        });
      });
      
      req.on('error', reject);
      req.end();
    });
    
    // 处理返回结果
    if (result && result.Response && result.Response.MediaList) {
      // 遍历媒体列表，找到匹配的视频
      for (const media of result.Response.MediaList) {
        if (media.Name && (media.Name === title || media.Name.includes(title))) {
          console.log(`通过标题匹配到FileId: ${media.FileId} (标题: ${media.Name})`);
          return media.FileId;
        }
      }
    }
    
    console.log(`未找到匹配的视频: ${title}`);
    return null;
  } catch (error) {
    console.error('通过标题查询视频失败:', error);
    return null;
  }
}

/**
 * 章节转码API
 * POST /api/courses/[courseId]/chapters/[chapterId]/transcode
 * 用于为章节视频创建转码任务
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ courseId: string, chapterId: string }> }) {
  try {
    const { courseId, chapterId } = await params;
    const { procedureName } = await request.json().catch(() => ({ procedureName: 'transcodeMP4' }));

    // 验证参数
    if (!courseId || typeof courseId !== 'string') {
      return NextResponse.json({ error: '无效的课程ID' }, { status: 400 });
    }

    if (!chapterId || typeof chapterId !== 'string') {
      return NextResponse.json({ error: '无效的章节ID' }, { status: 400 });
    }

    // 初始化Supabase客户端
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY! // 使用服务角色密钥，具有更高权限
    );

    // 1. 获取章节信息
    const { data: chapter, error: chapterError } = await supabase
      .from('course_chapters')
      .select('id, video_url, transcoding_task_id, transcoding_status, title')
      .eq('id', chapterId)
      .eq('course_id', courseId)
      .single();

    if (chapterError) {
      console.error('查询章节信息失败:', chapterError);
      return NextResponse.json({ error: '查询章节信息失败' }, { status: 500 });
    }

    if (!chapter) {
      return NextResponse.json({ error: '章节不存在' }, { status: 404 });
    }

    if (!chapter.video_url) {
      return NextResponse.json({ error: '章节没有视频地址' }, { status: 400 });
    }

    // 2. 调用腾讯云转码API
    let transcodingTaskId = chapter.transcoding_task_id;
    let fileIdForTranscode = chapter.transcoding_task_id;
    
    // 如果没有转码任务ID，尝试从video_url中截取FileId
    if (!fileIdForTranscode) {
      // 从video_url中截取FileId
      const videoUrl = chapter.video_url;
      if (videoUrl) {
        // 腾讯云视频URL格式示例：
        // 1. https://xxx.vod2.myqcloud.com/xxx/{fileId}.mp4
        // 2. https://xxx.vod2.myqcloud.com/{fileId}.mp4
        // 3. https://xxx.vod2.myqcloud.com/xxx/{fileId}/xxx.mp4
        // 4. https://xxx.vod-qcloud.com/xxx/{fileId}/xxx.mp4 (用户提供的格式)
        // 5. 用户确认：FileId都是19位的数字构成，从视频地址最后一个/往前取19个数字
        // 例如：https://example.com/path/1234567890123456789/filename.mp4，其中1234567890123456789是FileId
        
        // 方式1：优先从最后一个/前面提取19位数字（用户确认的正确格式）
        const lastSlashIndex = videoUrl.lastIndexOf('/');
        if (lastSlashIndex > 0) {
          // 找到最后一个/前面的部分
          const partBeforeLastSlash = videoUrl.substring(0, lastSlashIndex);
          
          // 从该部分末尾提取19位数字
          const nineteenDigitMatch = partBeforeLastSlash.match(/(\d{19})$/);
          if (nineteenDigitMatch && nineteenDigitMatch[1]) {
            fileIdForTranscode = nineteenDigitMatch[1];
            console.log(`从最后一个/前面提取19位数字FileId: ${fileIdForTranscode}`);
          }
        }
        
        // 方式2：如果方式1失败，尝试从URL中提取任意19位连续数字
        if (!fileIdForTranscode) {
          const anyNineteenDigitMatch = videoUrl.match(/(\d{19})/);
          if (anyNineteenDigitMatch && anyNineteenDigitMatch[1]) {
            fileIdForTranscode = anyNineteenDigitMatch[1];
            console.log(`从URL提取19位数字FileId: ${fileIdForTranscode}`);
          }
        }
        
        // 方式3：如果方式2失败，尝试从URL部分中查找19位数字
        if (!fileIdForTranscode) {
          // 将URL按斜杠分割，获取所有部分
          const urlParts = videoUrl.split('/');
          
          // 遍历所有URL部分，查找包含19位数字的部分
          for (const part of urlParts) {
            const partMatch = part.match(/(\d{19})/);
            if (partMatch && partMatch[1]) {
              fileIdForTranscode = partMatch[1];
              console.log(`从URL部分提取19位数字FileId: ${fileIdForTranscode}`);
              break;
            }
          }
        }
        
        // 方式4：如果所有方式都失败，尝试原有提取方式
        if (!fileIdForTranscode) {
          // 将URL按斜杠分割，获取所有部分
          const urlParts = videoUrl.split('/');
          
          // 查找包含.mp4的部分的前一个部分，这通常是FileId
          const mp4Index = urlParts.findIndex((part: string) => part.endsWith('.mp4'));
          if (mp4Index > 0) {
            // 获取.mp4前一个部分作为FileId
            fileIdForTranscode = urlParts[mp4Index - 1];
            console.log(`从video_url截取FileId方式4: ${fileIdForTranscode}`);
          } 
          // 方式5：如果上述方法失败，尝试正则匹配
          else {
            // 匹配格式：https://xxx.vod2.myqcloud.com/xxx/{fileId}.mp4
            let match = videoUrl.match(/\/([a-zA-Z0-9]+)\.mp4/i);
            if (match && match[1]) {
              fileIdForTranscode = match[1];
              console.log(`从video_url截取FileId方式5: ${fileIdForTranscode}`);
            } 
            // 匹配格式：https://xxx.vod2.myqcloud.com/xxx/{fileId}/xxx.mp4
            else {
              // 匹配最后一个斜杠前的字符串作为FileId
              match = videoUrl.match(/\/([a-zA-Z0-9]+)\/[^/]+$/i);
              if (match && match[1]) {
                fileIdForTranscode = match[1];
                console.log(`从video_url截取FileId方式6: ${fileIdForTranscode}`);
              }
            }
          }
          
          // 额外处理：如果提取到的FileId包含字母和数字，尝试提取纯数字部分作为实际FileId
          // 例如：从46f24f045145403706968124581中提取5145403706968124581
          if (fileIdForTranscode && /[a-zA-Z]/.test(fileIdForTranscode)) {
            const pureNumberMatch = fileIdForTranscode.match(/(\d+)$/);
            if (pureNumberMatch && pureNumberMatch[1]) {
              const pureFileId = pureNumberMatch[1];
              console.log(`提取纯数字FileId: 从${fileIdForTranscode}中提取出${pureFileId}`);
              fileIdForTranscode = pureFileId;
            }
          }
        }
      }
      
      // 如果仍然没有FileId，尝试通过视频标题匹配
      if (!fileIdForTranscode) {
        console.error(`无法从视频URL提取FileId: ${chapter.video_url}`);
        
        // 尝试通过视频标题匹配FileId
        if (chapter.title) {
          console.log(`尝试通过视频标题匹配FileId: ${chapter.title}`);
          fileIdForTranscode = await searchMediaByTitle(chapter.title);
          
          if (fileIdForTranscode) {
            console.log(`通过视频标题成功匹配到FileId: ${fileIdForTranscode}`);
          }
        }
        
        // 如果仍然没有FileId，返回更友好的错误信息
        if (!fileIdForTranscode) {
          return NextResponse.json({ 
            error: '视频错误请点击修改，重新上传提交视频', 
            details: `无法从视频URL提取FileId，也无法通过标题匹配。视频URL: ${chapter.video_url}，视频标题: ${chapter.title}`
          }, { status: 400 });
        }
      }
      
      // 构建完整的转码API URL
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
      const transcodeApiUrl = `${baseUrl}/api/tencent/process-media`;
      
      console.log(`开始调用腾讯云转码API，FileId: ${fileIdForTranscode}, ProcedureName: ${procedureName || 'transcodeMP4'}`);
      
      // 调用腾讯云转码API
      const transcodeResponse = await fetch(transcodeApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileId: fileIdForTranscode, // 使用截取的正确FileId
          procedureName: procedureName || 'transcodeMP4'
        }),
      });

      const transcodeData = await transcodeResponse.json();
      
      console.log(`转码API调用结果，状态码: ${transcodeResponse.status}, 响应: ${JSON.stringify(transcodeData)}`);
      
      // 检查转码API调用结果
      if (!transcodeResponse.ok) {
        console.error('调用转码API失败:', transcodeData);
        return NextResponse.json({ 
          error: '视频无法获取，请点击修改重新上传视频', 
          details: transcodeData.error || JSON.stringify(transcodeData),
          fileId: fileIdForTranscode,
          procedureName: procedureName || 'transcodeMP4'
        }, { status: 500 });
      }
      
      // 验证腾讯云返回的转码结果
      if (!transcodeData || !transcodeData.Response) {
        console.error('转码API返回结果格式不正确:', transcodeData);
        return NextResponse.json({ 
          error: '转码API返回结果格式不正确', 
          details: JSON.stringify(transcodeData),
          fileId: fileIdForTranscode
        }, { status: 500 });
      }
      
      // 检查腾讯云是否真正创建了转码任务
      if (!transcodeData.Response.MediaProcessResultSet && !transcodeData.Response.TaskId) {
        console.error('腾讯云未成功创建转码任务:', transcodeData);
        return NextResponse.json({ 
          error: '腾讯云未成功创建转码任务', 
          details: JSON.stringify(transcodeData),
          fileId: fileIdForTranscode
        }, { status: 500 });
      }
      
      // 使用腾讯云返回的任务ID或FileId作为转码任务ID
      transcodingTaskId = transcodeData.Response.TaskId || fileIdForTranscode;
      console.log(`转码任务创建成功，任务ID: ${transcodingTaskId}`);
    }

    // 3. 更新章节转码状态
    const { error: updateError } = await supabase
      .from('course_chapters')
      .update({
        transcoding_status: 'PROCESSING',
        transcoding_task_id: transcodingTaskId,
        transcoding_error: null
      })
      .eq('id', chapterId)
      .eq('course_id', courseId);

    if (updateError) {
      console.error('更新章节转码状态失败:', updateError);
      return NextResponse.json({ error: '更新章节转码状态失败' }, { status: 500 });
    }

    // 4. 返回成功响应
    return NextResponse.json({
      success: true,
      message: '转码任务已创建',
      transcoding_task_id: transcodingTaskId,
      transcoding_status: 'PROCESSING'
    });

  } catch (error) {
    console.error('章节转码失败:', error);
    
    // 增强错误信息，添加更详细的错误描述
    let errorDetails = String(error);
    if (error instanceof TypeError && errorDetails.includes('Failed to parse URL')) {
      errorDetails = `URL解析失败: ${errorDetails}。请检查NEXT_PUBLIC_BASE_URL环境变量配置是否正确。`;
    }
    
    return NextResponse.json({ error: '视频无法获取，请点击修改重新上传视频', details: errorDetails }, { status: 500 });
  }
}
