import { NextResponse } from 'next/server'

// 服务器端实现处理媒体功能
async function processMedia(fileId: string, processName: string, taskName: string, url?: string) {
  try {
    // console.log('开始导入腾讯云SDK (v4.1.144)...')
    
    // 创建一个简单的包装函数来处理API调用
    async function callVodApi(fileId: string, processName: string, taskName: string, url?: string) {
      // 直接使用try-catch包装整个SDK调用过程
      try {
        // 首先尝试最基本的导入方式
        const tencentcloud = require('tencentcloud-sdk-nodejs')
        
        // 尝试不同版本的vod模块
        let vodClient
        const possibleVersions = ['v20180717', 'v20240718']
        
        for (const version of possibleVersions) {
          if (tencentcloud.vod && tencentcloud.vod[version] && tencentcloud.vod[version].Client) {
            vodClient = tencentcloud.vod[version].Client
            break
          }
        }
        
        if (!vodClient) {
          // 如果找不到特定版本，尝试直接从vod模块获取Client
          if (tencentcloud.vod && tencentcloud.vod.Client) {
            vodClient = tencentcloud.vod.Client
          } else {
            throw new Error('无法找到VodClient')
          }
        }
        
        // 确定要调用的API和创建相应的请求对象
        let apiMethod: string = 'ProcessMedia' // 默认API方法
        let req: any
        
        // 尝试获取请求模型
        let requestClass
        for (const version of possibleVersions) {
          if (tencentcloud.vod && tencentcloud.vod[version] && tencentcloud.vod[version].Models) {
            if (processName === 'CoverBySnapshot' && tencentcloud.vod[version].Models.ProcessMediaBySnapshotRequest) {
              requestClass = tencentcloud.vod[version].Models.ProcessMediaBySnapshotRequest
              apiMethod = 'ProcessMediaBySnapshot'
              break
            } else if (processName === 'Transcode' && tencentcloud.vod[version].Models.ProcessMediaRequest) {
              requestClass = tencentcloud.vod[version].Models.ProcessMediaRequest
              apiMethod = 'ProcessMedia'
              break
            } else if (processName === 'ExtractTraceWatermark' && tencentcloud.vod[version].Models.ExtractTraceWatermarkRequest) {
              requestClass = tencentcloud.vod[version].Models.ExtractTraceWatermarkRequest
              apiMethod = 'ExtractTraceWatermark'
              break
            }
          }
        }
        
        // 如果找不到模型类，使用普通对象
        if (requestClass) {
          req = new requestClass()
        } else {
          req = {}
        }
        
        // 设置请求参数
        req.FileId = fileId
        
        if (processName === 'CoverBySnapshot') {
          req.SnapshotConfigure = {
            SnapshotByTimeOffsetSet: [
              {
                FileName: `${fileId}-cover`,
                TimeOffset: 0,
                Width: 1280,
                Height: 720
              }
            ]
          }
        } else if (processName === 'Transcode') {
          // 确保MediaProcessTask是正确的对象格式，包含TranscodeTaskSet数组
          req.MediaProcessTask = {
            TranscodeTaskSet: [
              {
                Definition: 100030, // 使用STD-H264-MP4-720P
                WatermarkSet: [],
                TraceWatermarkId: ''
              }
            ],
            AdaptiveDynamicStreamingTaskSet: []
          }
          
          // 添加回调配置
          req.TaskNotifyConfig = {
            NotifyUrl: process.env.TENCENT_VOD_NOTIFY_URL || `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/api/tencent/callback`,
            NotifyMode: 'FinishNotify',
            NotifyLevel: 'Normal'
          }
        } else if (processName === 'ExtractTraceWatermark' && url) {
          req.Url = url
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
          cred = new credClass({
            secretId: process.env.TENCENT_SECRET_ID!,
            secretKey: process.env.TENCENT_SECRET_KEY!,
          })
        } else {
          cred = {
            secretId: process.env.TENCENT_SECRET_ID!,
            secretKey: process.env.TENCENT_SECRET_KEY!,
          }
        }
        
        // 创建客户端实例
        const client = new vodClient(cred, 'ap-guangzhou')
        
        // 尝试调用API
        const result = await client[apiMethod](req)
        
        // 验证腾讯云API返回结果
        if (!result || !result.Response) {
          throw new Error('腾讯云API返回结果格式不正确: ' + JSON.stringify(result))
        }
        
        // 检查腾讯云API返回的错误
        if (result.Response.Error) {
          const error = result.Response.Error
          throw new Error(`腾讯云API调用失败: ${error.Code} - ${error.Message}`)
        }
        
        return result
      } catch (innerError) {
        console.error('API调用内部错误:', innerError)
        // 如果原始API调用失败，尝试使用简化的请求格式
        
        // 这是一个后备方案，直接使用HTTP请求调用腾讯云API
        const https = require('https')
        const crypto = require('crypto')
        
        // 构建API请求
        const timestamp = Math.floor(Date.now() / 1000)
        const nonce = Math.floor(Math.random() * 1000000)
        const secretId = process.env.TENCENT_SECRET_ID!
        const secretKey = process.env.TENCENT_SECRET_KEY!
        
        // 确定API路径和参数
        let action: string = 'ProcessMedia' // 默认API动作
        const params: any = {
          FileId: fileId,
          Version: '2018-07-17',
          Region: 'ap-guangzhou',
          Timestamp: timestamp,
          Nonce: nonce,
          SecretId: secretId
        }
        
        if (processName === 'CoverBySnapshot') {
          action = 'ProcessMediaBySnapshot'
          params.SnapshotConfigure = JSON.stringify({
            SnapshotByTimeOffsetSet: [
              {
                FileName: `${fileId}-cover`,
                TimeOffset: 0,
                Width: 1280,
                Height: 720
              }
            ]
          })
        } else if (processName === 'Transcode') {
          action = 'ProcessMedia'
          // 使用正确的参数结构 - MediaProcessTask包含TranscodeTaskSet
          params.MediaProcessTask = JSON.stringify({
            TranscodeTaskSet: [
              {
                Definition: 100030, // 使用STD-H264-MP4-720P
              }
            ]
          })
          
          // 添加回调配置
          params.TaskNotifyConfig = JSON.stringify({
            NotifyUrl: process.env.TENCENT_VOD_NOTIFY_URL || `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/api/tencent/callback`,
            NotifyMode: 'FinishNotify',
            NotifyLevel: 'Normal'
          })
        } else if (processName === 'ExtractTraceWatermark' && url) {
          action = 'ExtractTraceWatermark'
          params.Url = url
        }
        
        params.Action = action
        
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
                // 检查HTTP状态码
                if (res.statusCode !== 200) {
                  reject(new Error(`腾讯云API返回错误状态码: ${res.statusCode} - ${data}`))
                  return
                }
                
                const result = JSON.parse(data)
                
                // 验证腾讯云API返回结果
                if (!result || !result.Response) {
                  reject(new Error('腾讯云API返回结果格式不正确: ' + data))
                  return
                }
                
                // 检查腾讯云API返回的错误
                if (result.Response.Error) {
                  const error = result.Response.Error
                  reject(new Error(`腾讯云API调用失败: ${error.Code} - ${error.Message}`))
                  return
                }
                
                resolve(result)
              } catch (e) {
                reject(new Error(`解析腾讯云API返回结果失败: ${String(e)} - ${data}`))
              }
            })
          })
          
          req.on('error', reject)
          req.end()
        })
      }
    }
    
    // 执行API调用
    const result = await callVodApi(fileId, processName, taskName, url)
    return result
  } catch (error) {
    console.error('SDK错误:', error)
    throw error
  }
}

// 新增：执行任务流API
async function executeProcedure(fileId: string, procedureName: string) {
  try {
    // 检查环境变量
    if (!process.env.TENCENT_SECRET_ID || !process.env.TENCENT_SECRET_KEY) {
      throw new Error('腾讯云凭据未配置')
    }
    
    // 输出凭据信息（仅用于调试，生产环境应移除）
    console.log('腾讯云凭据配置:', {
      secretId: process.env.TENCENT_SECRET_ID?.substring(0, 10) + '...', // 仅显示前10个字符
      secretKey: process.env.TENCENT_SECRET_KEY?.substring(0, 10) + '...', // 仅显示前10个字符
      procedureName
    })
    
    // 首先尝试使用SDK调用
    try {
      // 直接使用require导入SDK
      const tencentcloud = require('tencentcloud-sdk-nodejs')
      
      // 尝试不同版本的vod模块
      let vodClient
      const possibleVersions = ['v20180717', 'v20240718']
      
      // 查找合适的客户端版本
      for (const version of possibleVersions) {
        if (tencentcloud.vod && tencentcloud.vod[version] && tencentcloud.vod[version].Client) {
          vodClient = tencentcloud.vod[version].Client
          break
        }
      }
      
      if (!vodClient) {
        throw new Error('无法找到VodClient')
      }
      
      // 创建凭证
      let Credential
      if (tencentcloud.common && tencentcloud.common.credential) {
        Credential = tencentcloud.common.credential.BasicCredential || tencentcloud.common.credential.Credential
      } else if (tencentcloud.BasicCredential) {
        Credential = tencentcloud.BasicCredential
      } else if (tencentcloud.Credential) {
        Credential = tencentcloud.Credential
      }
      
      if (!Credential) {
        throw new Error('无法找到Credential类')
      }
      
      // 创建凭证实例
      const cred = new Credential({
        secretId: process.env.TENCENT_SECRET_ID,
        secretKey: process.env.TENCENT_SECRET_KEY
      })
      
      // 创建客户端实例
      const client = new vodClient(cred, 'ap-guangzhou')
      
      // 构建请求参数 - ProcessMediaByProcedure API不支持TaskNotifyConfig参数
      const req = {
        FileId: fileId,
        ProcedureName: procedureName
      }
      
      // 调用执行任务流API
      const result = await client.ProcessMediaByProcedure(req)
      
      // 验证腾讯云API返回结果
      if (!result || !result.Response) {
        throw new Error('腾讯云API返回结果格式不正确: ' + JSON.stringify(result))
      }
      
      // 检查腾讯云API返回的错误
      if (result.Response.Error) {
        const error = result.Response.Error
        throw new Error(`腾讯云API调用失败: ${error.Code} - ${error.Message}`)
      }
      
      return result
    } catch (sdkError) {
      console.error('SDK调用失败，尝试使用HTTP请求:', sdkError)
      
      // SDK调用失败，使用HTTP请求作为后备方案
      const https = require('https')
      const crypto = require('crypto')
      
      // 构建API请求
      const timestamp = Math.floor(Date.now() / 1000)
      const nonce = Math.floor(Math.random() * 1000000)
      const secretId = process.env.TENCENT_SECRET_ID!
      const secretKey = process.env.TENCENT_SECRET_KEY!
      
      // 确定API路径和参数 - ProcessMediaByProcedure API不支持TaskNotifyConfig参数
      const action = 'ProcessMediaByProcedure'
      const params: any = {
        FileId: fileId,
        ProcedureName: procedureName,
        Version: '2018-07-17',
        Region: 'ap-guangzhou',
        Timestamp: timestamp,
        Nonce: nonce,
        SecretId: secretId
      }
      
      params.Action = action
      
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
              // 检查HTTP状态码
              if (res.statusCode !== 200) {
                reject(new Error(`腾讯云API返回错误状态码: ${res.statusCode} - ${data}`))
                return
              }
              
              const result = JSON.parse(data)
              
              // 验证腾讯云API返回结果
              if (!result || !result.Response) {
                reject(new Error('腾讯云API返回结果格式不正确: ' + data))
                return
              }
              
              // 检查腾讯云API返回的错误
              if (result.Response.Error) {
                const error = result.Response.Error
                reject(new Error(`腾讯云API调用失败: ${error.Code} - ${error.Message}`))
                return
              }
              
              resolve(result)
            } catch (e) {
              reject(new Error(`解析腾讯云API返回结果失败: ${String(e)} - ${data}`))
            }
          })
        })
        
        req.on('error', reject)
        req.end()
      })
    }
  } catch (error) {
    console.error('执行任务流失败:', error)
    throw error
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { fileId, processName, taskName, url, procedureName } = body
    
    if (!fileId) {
      return NextResponse.json({ error: '缺少必要参数 fileId' }, { status: 400 })
    }
    
    // 检查环境变量
    if (!process.env.TENCENT_SECRET_ID || !process.env.TENCENT_SECRET_KEY) {
      return NextResponse.json({ error: '腾讯云凭据未配置' }, { status: 400 })
    }
    
    let result
    
    // 如果提供了procedureName，使用任务流模板转码
    if (procedureName) {
      console.log(`执行任务流: FileId=${fileId}, ProcedureName=${procedureName}`)
      result = await executeProcedure(fileId, procedureName)
    } else if (processName && taskName) {
      // 兼容旧的处理方式
      result = await processMedia(fileId, processName, taskName, url)
    } else {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 })
    }
    
    return NextResponse.json(result)
  } catch (error) {
    console.error('处理媒体错误:', error)
    return NextResponse.json({ error: '处理媒体失败', details: String(error) }, { status: 500 })
  }
}