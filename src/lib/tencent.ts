// Browser-compatible tencentcloud VOD utilities
// Note: Server-side operations should be handled through API routes
import { createHash } from 'crypto-browserify'

// Types definition
export type TencentVodConfig = {
  secretId: string
  secretKey: string
  region: string
  subAppId?: string
  procedureName?: string
}

export type ApplyUploadResponse = {
  VodSessionKey: string
  UploadUrls: string[]
  UploadSignatures: string[]
}

export type CommitUploadResponse = {
  FileId: string
  MediaUrl: string
  CoverUrl: string
}

// Client-side only configuration (no sensitive credentials)
export const getTencentConfig = (): Partial<TencentVodConfig> => ({
  region: process.env.NEXT_PUBLIC_TENCENT_REGION || 'ap-guangzhou',
  subAppId: process.env.NEXT_PUBLIC_TENCENT_SUB_APP_ID,
})

// Browser-compatible signature creation for VOD uploads
export const createVodUploadSignature = () => {
  // This is a simplified version that should be replaced by a server-side API call
  // For production, use a server route to generate the signature securely
  return {
    success: false,
    message: 'Please use server-side API to generate upload signatures',
    data: {
      Signature: '',
      ExpireTime: 0,
    }
  }
}

// Browser-side upload utilities
export const uploadFileToVod = async (file: File, uploadParams: {
  uploadUrl: string;
  signature: string;
}): Promise<Response> => {
  const formData = new FormData()
  formData.append('key', file.name)
  formData.append('signature', uploadParams.signature)
  formData.append('file', file)
  
  return fetch(uploadParams.uploadUrl, {
    method: 'POST',
    body: formData,
  })
}

// Helper function to generate file hash in browser
export const generateFileHash = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const arrayBuffer = event.target?.result as ArrayBuffer
        // 将ArrayBuffer转换为Buffer对象
        const buffer = Buffer.from(arrayBuffer)
        const hash = createHash('md5')
          .update(buffer)
          .digest('hex')
        resolve(hash)
      } catch (error) {
        reject(error)
      }
    }
    reader.onerror = reject
    reader.readAsArrayBuffer(file)
  })
}

// Check if browser environment supports necessary features
export const isVodSupportedInBrowser = (): boolean => {
  return typeof window !== 'undefined' && 
         typeof FormData !== 'undefined' && 
         typeof fetch !== 'undefined'
}

// Check if Tencent Cloud VOD configuration is complete
export const isTencentConfigured = (): boolean => {
  return !!(process.env.TENCENT_SECRET_ID && 
           process.env.TENCENT_SECRET_KEY && 
           process.env.TENCENT_REGION)
}

// API endpoint helpers for server-side operations
export const applyUpload = async (options: {
  courseId: string;
  mediaName?: string; 
  mediaType?: string; 
  coverType?: string; 
  sessionContext?: string; 
  sessionId?: string; 
  procedure?: string;
}) => {
  try {
    const response = await fetch('/api/tencent-vod/apply-upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(options),
    })
    
    if (!response.ok) {
      throw new Error(`API request failed: ${response.status}`)
    }
    
    return await response.json()
  } catch (error) {
    console.error('Error in applyUpload:', error)
    throw error
  }
}

export const commitUpload = async (vodSessionKey: string, subAppId?: string) => {
  try {
    const response = await fetch('/api/tencent-vod/commit-upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ vodSessionKey, subAppId }),
    })
    
    if (!response.ok) {
      throw new Error(`API request failed: ${response.status}`)
    }
    
    return await response.json()
  } catch (error) {
    console.error('Error in commitUpload:', error)
    throw error
  }
}

export const describeMediaInfos = async (fileIds: string[]) => {
  try {
    // 服务器端需要使用完整URL，客户端可以使用相对URL
    const baseUrl = typeof window !== 'undefined' 
      ? '' 
      : `http://localhost:${process.env.PORT || 3000}`;
    
    const response = await fetch(`${baseUrl}/api/tencent-vod/describe-media-infos?fileIds=${fileIds.join(',')}`, {
      method: 'GET',
    })
    
    if (!response.ok) {
      throw new Error(`API request failed: ${response.status}`)
    }
    
    return await response.json()
  } catch (error) {
    console.error('Error in describeMediaInfos:', error)
    throw error
  }
}

// Update cover image for a VOD file
export const updateVodCover = async (fileId: string, coverUrl: string, subAppId?: string) => {
  try {
    const response = await fetch('/api/tencent-vod/update-cover', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fileId, coverUrl, subAppId }),
    })
    
    if (!response.ok) {
      throw new Error(`API request failed: ${response.status}`)
    }
    
    return await response.json()
  } catch (error) {
    console.error('Error in updateVodCover:', error)
    throw error
  }
}

// Note: Server-side operations like updateVodCover and processMediaWithProcedure
// should be moved to API routes (pages/api or app/api) and accessed through fetch
