import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// 确保环境变量有默认值，避免undefined
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
let serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

// 更严格的密钥有效性检查
const isInvalidKey = (key: string): boolean => {
  return !key || key.length < 10 || key.includes('xxxxxxxx') || key === 'undefined'
}

// 检查服务角色密钥是否有效
if (isInvalidKey(serviceRoleKey)) {
  console.warn('检测到服务角色密钥无效或为占位符，将使用匿名密钥作为回退')
  serviceRoleKey = anonKey
}

// 确保匿名密钥至少有基本长度
if (!anonKey || anonKey.length < 10) {
  console.error('Supabase匿名密钥缺失或无效，应用将无法正常连接数据库')
} else {
  console.log('Supabase配置状态:')
  console.log('- URL:', supabaseUrl ? '已配置' : '未配置')
  console.log('- 匿名密钥:', anonKey ? '已配置' : '未配置')
  console.log('- 服务角色密钥:', serviceRoleKey === anonKey ? '使用匿名密钥' : '已配置')
}

const createSupabaseClient = (key: string): SupabaseClient => {
  try {
    // 再次检查参数有效性
    if (!supabaseUrl) {
      throw new Error('Supabase URL未配置')
    }
    if (!key || key.length < 10) {
      throw new Error('Supabase密钥未配置或无效')
    }
    
    const client = createClient(supabaseUrl, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    })
    console.log('Supabase客户端创建成功')
    return client
  } catch (error) {
    console.error('创建Supabase客户端失败:', error)
    // 尝试创建一个最小配置的客户端作为最后的回退
    try {
      console.warn('尝试使用最小配置创建回退客户端')
      const fallbackClient = createClient(supabaseUrl || '', key || 'fallback-key', {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: (url, options) => {
            console.warn('警告：使用了回退客户端配置，请求可能会失败')
            return fetch(url, options)
          }
        }
      })
      return fallbackClient
    } catch (fallbackError) {
      console.error('创建回退客户端也失败:', fallbackError)
      throw fallbackError
    }
  }
}

// 安全初始化客户端
let publicClient: SupabaseClient
let serviceClient: SupabaseClient

try {
  publicClient = createSupabaseClient(anonKey)
  serviceClient = createSupabaseClient(serviceRoleKey)
} catch (error) {
  console.error('客户端初始化失败，应用可能无法正常工作:', error)
  // 抛出错误以便上层应用知道初始化失败
  throw error
}

export const getSupabasePublicClient = () => publicClient
export const getSupabaseServiceClient = () => serviceClient
