import jwt from 'jsonwebtoken';
import type { SessionUser } from './session';
import type { SignOptions } from 'jsonwebtoken';

// JWT配置
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || '12h') as SignOptions['expiresIn']; // JWT过期时间

if (!JWT_SECRET) {
  throw new Error('Missing required env var: JWT_SECRET');
}

export const JWT_COOKIE_NAME = 'admin_jwt';

/**
 * 生成JWT token
 * @param user 用户信息
 * @returns JWT token
 */
export const generateJwt = (user: SessionUser): string => {
  // 使用类型断言来绕过TypeScript的类型检查，jsonwebtoken库在运行时会正确处理
  return jwt.sign(
    { 
      userId: user.userId, 
      username: user.username, 
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      miniAppId: user.miniAppId,
      miniAppName: user.miniAppName,
      wechatAppId: user.wechatAppId,
    },
    JWT_SECRET as string,
    { expiresIn: JWT_EXPIRES_IN }
  );
};

/**
 * 验证JWT token
 * @param token JWT token
 * @returns 验证结果，包含用户信息或错误
 */
export const verifyJwt = (token: string): { valid: boolean; user: SessionUser | null; error: string | null } => {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as SessionUser & { exp?: number };
    if (!decoded.userId || !decoded.username || !Number.isFinite(decoded.exp)) {
      throw new Error('Invalid session claims')
    }
    return { valid: true, user: decoded, error: null };
  } catch (error) {
    return { 
      valid: false, 
      user: null, 
      error: error instanceof Error ? error.message : 'Invalid token' 
    };
  }
};

/**
 * 解析JWT token
 * @param token JWT token
 * @returns 解析后的用户信息或null
 */
export const decodeJwt = (token: string): SessionUser | null => {
  try {
    return jwt.decode(token) as SessionUser;
  } catch {
    return null;
  }
};
