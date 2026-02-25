import { NextResponse } from 'next/server'

// 服务器端实现获取媒体信息功能
async function describeMediaInfos(fileId: string) {
  try {
    // console.log('开始导入腾讯云SDK (v4.1.144)...')
    
    // 创建一个简单的包装函数来处理API调用
    async function callVodApi(fileId: string) {
      // 直接使用try-catch包装整个SDK调用过程
      try {
        // 首先尝试最基本的导入方式
        const tencentcloud = require('tencentcloud-sdk-nodejs')
        
        // 输出SDK的完整结构以便调试
        // console.log('SDK顶层结构:', Object.keys(tencentcloud))
        // console.log('是否存在vod属性:', 'vod' in tencentcloud)
        // if ('vod' in tencentcloud) {
        //   console.log('vod的属性:', Object.keys(tencentcloud.vod))
        // }
        
        // 尝试不同版本的vod模块
        let vodClient
        const possibleVersions = ['v20180717', 'v20240718']
        
        for (const version of possibleVersions) {
          if (tencentcloud.vod && tencentcloud.vod[version] && tencentcloud.vod[version].Client) {
            // console.log(`找到${version}版本的Client`)
            vodClient = tencentcloud.vod[version].Client
            break
          }
        }
        
        if (!vodClient) {
          // 如果找不到特定版本，尝试直接从vod模块获取Client
          if (tencentcloud.vod && tencentcloud.vod.Client) {
            // console.log('从vod模块直接获取Client')
            vodClient = tencentcloud.vod.Client
          } else {
            throw new Error('无法找到VodClient')
          }
        }
        
        // 尝试获取请求模型
        let requestClass
        for (const version of possibleVersions) {
          if (tencentcloud.vod && tencentcloud.vod[version] && tencentcloud.vod[version].Models && 
              tencentcloud.vod[version].Models.DescribeMediaInfosRequest) {
            requestClass = tencentcloud.vod[version].Models.DescribeMediaInfosRequest
            break
          }
        }
        
        // 如果找不到模型类，使用普通对象
        let req
        if (requestClass) {
          req = new requestClass()
          req.FileIds = [fileId]
        } else {
          // console.log('使用普通对象替代请求类')
          req = { FileIds: [fileId] }
        }
        
        // 尝试获取凭证类
        let credClass
        if (tencentcloud.common && tencentcloud.common.credential) {
          credClass = tencentcloud.common.credential.BasicCredential || 
                     tencentcloud.common.credential.Credential
        } else if (tencentcloud.BasicCredential) {
          credClass = tencentcloud.BasicCredential
        } else if (tencentcloud.Credential) {
          credClass = tencentcloud.Credential
        }
        
        // 创建凭证对象
        let cred
        if (credClass && typeof credClass === 'function') {
          // console.log('使用构造函数创建凭证')
          cred = new credClass({
            secretId: process.env.TENCENT_SECRET_ID!,
            secretKey: process.env.TENCENT_SECRET_KEY!,
          })
        } else {
          // console.log('使用普通对象替代凭证类')
          cred = {
            secretId: process.env.TENCENT_SECRET_ID!,
            secretKey: process.env.TENCENT_SECRET_KEY!,
          }
        }
        
        // 创建客户端实例
        const client = new vodClient(cred, 'ap-guangzhou')
        
        // 尝试调用API
        // console.log('调用API DescribeMediaInfos...')
        const result = await client.DescribeMediaInfos(req)
        // console.log('API调用成功')
        return result
      } catch (innerError) {
        // console.error('API调用内部错误:', innerError)
        // 如果原始API调用失败，尝试使用简化的请求格式
        // console.log('尝试使用简化的请求格式...')
        
        // 这是一个后备方案，直接使用HTTP请求调用腾讯云API
        const https = require('https')
        const crypto = require('crypto')
        
        // 构建API请求
        const timestamp = Math.floor(Date.now() / 1000)
        const nonce = Math.floor(Math.random() * 1000000)
        const secretId = process.env.TENCENT_SECRET_ID!
        const secretKey = process.env.TENCENT_SECRET_KEY!
        
        // 构建参数
        const params: {
          Action: string;
          FileIds: string;
          Version: string;
          Region: string;
          Timestamp: number;
          Nonce: number;
          SecretId: string;
          [key: string]: any;
        } = {
          Action: 'DescribeMediaInfos',
          FileIds: fileId,
          Version: '2018-07-17',
          Region: 'ap-guangzhou',
          Timestamp: timestamp,
          Nonce: nonce,
          SecretId: secretId
        }
        
        // 生成签名
        const paramStr = Object.keys(params)
          .sort()
          .map(key => `${key}=${encodeURIComponent(params[key])}`)
          .join('&')
        
        const signStr = `GETvod.tencentcloudapi.com/?${paramStr}`
        const hmac = crypto.createHmac('sha1', secretKey)
        hmac.update(signStr)
        const signature = encodeURIComponent(hmac.digest('base64'))
        
        // 发送请求
        return new Promise((resolve, reject) => {
          const options = {
            hostname: 'vod.tencentcloudapi.com',
            path: `/?${paramStr}&Signature=${signature}`,
            method: 'GET'
          }
          
          const req = https.request(options, (res: any) => {
            let data = ''
            res.on('data', (chunk: any) => { data += chunk })
            res.on('end', () => {
              try {
                resolve(JSON.parse(data))
              } catch (e) {
                resolve({ raw: data })
              }
            })
          })
          
          req.on('error', reject)
          req.end()
        })
      }
    }
    
    // 执行API调用
    const result = await callVodApi(fileId)
    return result
  } catch (error) {
    // console.error('SDK错误:', error)
    throw error
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const fileId = searchParams.get('fileId')
    
    if (!fileId) {
      return NextResponse.json({ error: '缺少 fileId 参数' }, { status: 400 })
    }
    
    // 检查环境变量
    if (!process.env.TENCENT_SECRET_ID || !process.env.TENCENT_SECRET_KEY) {
      return NextResponse.json({ error: '腾讯云凭据未配置' }, { status: 400 })
    }
    
    const result = await describeMediaInfos(fileId)
    return NextResponse.json(result)
  } catch (error) {
    // console.error('获取媒体信息错误:', error)
    return NextResponse.json({ error: '获取媒体信息失败', details: String(error) }, { status: 500 })
  }
}