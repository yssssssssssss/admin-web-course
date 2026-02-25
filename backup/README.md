# 废弃文件说明

此目录包含已废弃的登录页面相关文件，这些文件已被从 `admin-web-codex` 项目迁移的新登录页面所取代。

## 废弃文件列表

- `login/` - 原登录页面组件
- `components/auth/` - 原登录表单组件
- `lib/server-session.ts` - 原服务器会话管理
- `lib/session.ts` - 原会话类型定义和编解码
- `lib/password.ts` - 原密码处理
- `lib/supabase.ts` - 原Supabase客户端配置
- `api/auth/` - 原登录相关API路由

## 新实现位置

新的登录功能已实现，使用了从 `admin-web-codex` 项目迁移的代码，位于：

- `src/app/login/` - 新登录页面组件
- `src/components/auth/` - 新登录表单组件
- `src/lib/server-session.ts` - 新服务器会话管理
- `src/lib/session.ts` - 新会话类型定义和编解码
- `src/lib/password.ts` - 新密码处理
- `src/lib/supabase.ts` - 新Supabase客户端配置
- `src/app/api/auth/` - 新登录相关API路由

## 注意事项

- 请勿修改或使用此目录中的文件，它们仅用于备份目的
- 所有新功能开发应使用新实现的登录功能
- 如有疑问，请联系项目负责人