# auth-session（登录与会话）

## 目的
为后台提供统一的登录与会话读取能力，供 API Routes 和页面鉴权使用。

## 模块概述
- **职责:** 登录、会话 Cookie/JWT 解析、`/api/auth/me` 用户信息补全
- **状态:** ✅稳定
- **最后更新:** 2026-01-27

## 规范

### 需求: API 路由统一鉴权
**模块:** auth-session
所有需要用户隔离的数据接口必须通过 `getSessionUser()` 获取当前会话用户，并在服务端进行过滤。

#### 场景: 未登录访问受限 API
前置条件
- 未携带有效 session/JWT cookie
- 预期结果：返回 401 `{ error: "未登录" }`

## API接口
### [POST] /api/auth/login
### [GET] /api/auth/me

## 依赖
- `src/lib/server-session.ts`
- `src/lib/session.ts`
- `src/lib/jwt.ts`

## 变更历史
- 当前无本模块变更记录

