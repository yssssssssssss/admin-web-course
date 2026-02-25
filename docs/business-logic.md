# 业务逻辑文档

## 1. 概述

本文档详细描述了系统的核心业务流程、功能模块划分、关键算法实现、接口定义及业务规则。系统采用Next.js框架开发，基于Supabase数据库，主要实现了在线教育平台的核心功能，包括用户认证、课程管理、章节管理、授权管理等。

## 2. 功能模块划分

### 2.1 模块架构图

```
┌─────────────────────────────────────────────────────────────────┐
│                          前端应用层                              │
├─────────────────┬─────────────────┬─────────────────┬───────────┤
│  认证模块       │  课程管理模块   │  章节管理模块   │  授权管理 │
│  (auth)         │  (courses)      │  (chapters)     │  (course- │
│                 │                 │                 │  authorization) │
└─────────────────┴─────────────────┴─────────────────┴───────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                          API层                                  │
├─────────────────┬─────────────────┬─────────────────┬───────────┤
│  /api/auth      │  /api/courses   │  /api/course-   │  /api/user│
│                 │                 │  chapters       │           │
└─────────────────┴─────────────────┴─────────────────┴───────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                          服务层                                  │
├─────────────────┬─────────────────┬─────────────────┬───────────┤
│  认证服务       │  课程服务       │  章节服务       │  媒体服务 │
│  (server-session) │  (courseService) │  (chapterService) │  (tencent) │
└─────────────────┴─────────────────┴─────────────────┴───────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                          数据层                                  │
├─────────────────┬─────────────────┬─────────────────┬───────────┤
│  users表        │  courses表      │  course_chapters表 │  course_ │
│                 │                 │                 │  authorizations表 │
└─────────────────┴─────────────────┴─────────────────┴───────────┘
```

### 2.2 核心模块说明

| 模块名称 | 主要功能 | 核心文件位置 | 依赖服务 |
|---------|---------|-------------|---------|
| 认证模块 | 用户登录、登出、获取当前用户信息 | src/app/api/auth/ | Supabase Auth |
| 课程管理模块 | 课程创建、查询、更新、删除 | src/app/api/courses/ | Supabase Database |
| 章节管理模块 | 章节创建、查询、更新、删除 | src/app/api/course-chapters/ | Supabase Database |
| 授权管理模块 | 课程授权、授权查询、授权管理 | src/app/api/courses/[courseId]/users/[userId]/authorizations/ | Supabase Database |
| 媒体上传模块 | 封面上传、视频上传、媒体处理 | src/app/api/cos/、src/app/api/tencent/、src/app/api/tencent-vod/ | 腾讯云COS、腾讯云VOD |
| 用户管理模块 | 用户信息查询、头像上传 | src/app/api/user/、src/app/api/users/ | Supabase Database |

## 3. 核心业务流程

### 3.1 用户认证流程

```mermaid
sequenceDiagram
    participant Client as 前端客户端
    participant API as API层
    participant Service as 服务层
    participant DB as 数据库
    
    Client->>API: POST /api/auth/login (用户名、密码)
    API->>Service: 调用认证服务
    Service->>DB: 查询用户信息
    DB-->>Service: 返回用户数据
    Service->>Service: 验证密码
    Service-->>API: 返回认证结果
    API-->>Client: 返回JWT令牌
    
    Client->>API: GET /api/auth/me (携带JWT令牌)
    API->>Service: 验证令牌
    Service->>DB: 查询当前用户信息
    DB-->>Service: 返回用户数据
    Service-->>API: 返回用户信息
    API-->>Client: 返回用户信息
    
    Client->>API: POST /api/auth/logout
    API->>Service: 销毁会话
    Service-->>API: 返回成功
    API-->>Client: 返回成功
```

### 3.2 课程创建流程

```mermaid
sequenceDiagram
    participant Client as 前端客户端
    participant API as API层
    participant Service as 服务层
    participant DB as 数据库
    
    Client->>API: POST /api/courses (课程信息)
    API->>Service: 验证用户权限
    Service->>DB: 插入课程数据
    DB-->>Service: 返回课程ID
    Service-->>API: 返回创建结果
    API-->>Client: 返回课程信息
```

### 3.3 章节管理流程

```mermaid
sequenceDiagram
    participant Client as 前端客户端
    participant API as API层
    participant Service as 服务层
    participant DB as 数据库
    
    Client->>API: GET /api/course-chapters?courseId=xxx
    API->>Service: 验证用户权限
    Service->>DB: 查询章节数据
    DB-->>Service: 返回章节列表
    Service-->>API: 返回章节列表
    API-->>Client: 返回章节数据
    
    Client->>API: POST /api/course-chapters (章节信息)
    API->>Service: 验证用户权限
    Service->>DB: 插入章节数据
    DB-->>Service: 返回章节ID
    Service-->>API: 返回创建结果
    API-->>Client: 返回章节信息
    
    Client->>API: PUT /api/course-chapters/[chapterId] (更新信息)
    API->>Service: 验证用户权限
    Service->>DB: 更新章节数据
    DB-->>Service: 返回更新结果
    Service-->>API: 返回更新结果
    API-->>Client: 返回成功
    
    Client->>API: DELETE /api/course-chapters/[chapterId]
    API->>Service: 验证用户权限
    Service->>DB: 删除章节数据
    DB-->>Service: 返回删除结果
    Service-->>API: 返回删除结果
    API-->>Client: 返回成功
```

### 3.4 用户授权流程

```mermaid
sequenceDiagram
    participant Client as 前端客户端
    participant API as API层
    participant Service as 服务层
    participant DB as 数据库
    
    Client->>API: POST /api/courses/[courseId]/users/[userId]/authorizations (授权信息)
    API->>Service: 验证用户权限
    Service->>DB: 插入授权记录
    DB-->>Service: 返回授权ID
    Service-->>API: 返回创建结果
    API-->>Client: 返回授权信息
    
    Client->>API: GET /api/courses/[courseId]/users/[userId]/authorizations
    API->>Service: 验证用户权限
    Service->>DB: 查询授权记录
    DB-->>Service: 返回授权列表
    Service-->>API: 返回授权列表
    API-->>Client: 返回授权数据
```

## 4. API接口定义

### 4.1 认证接口

#### 4.1.1 用户登录

- **接口路径**：`POST /api/auth/login`
- **功能描述**：用户登录，获取JWT令牌
- **请求参数**：
  ```json
  {
    "username": "string",
    "password": "string"
  }
  ```
- **响应参数**：
  ```json
  {
    "token": "string",
    "user": {
      "userId": "string",
      "userName": "string",
      "avatarUrl": "string"
    }
  }
  ```
- **状态码**：
  - 200：登录成功
  - 401：用户名或密码错误
  - 500：服务器错误

#### 4.1.2 用户登出

- **接口路径**：`POST /api/auth/logout`
- **功能描述**：用户登出，销毁会话
- **请求参数**：无
- **响应参数**：
  ```json
  {
    "success": true
  }
  ```
- **状态码**：
  - 200：登出成功
  - 500：服务器错误

#### 4.1.3 获取当前用户信息

- **接口路径**：`GET /api/auth/me`
- **功能描述**：获取当前登录用户的信息
- **请求参数**：无（需要携带JWT令牌）
- **响应参数**：
  ```json
  {
    "userId": "string",
    "userName": "string",
    "avatarUrl": "string",
    "phone": "string"
  }
  ```
- **状态码**：
  - 200：获取成功
  - 401：未登录
  - 500：服务器错误

### 4.2 课程管理接口

#### 4.2.1 获取课程列表

- **接口路径**：`GET /api/courses`
- **功能描述**：获取当前用户的课程列表
- **请求参数**：无（需要携带JWT令牌）
- **响应参数**：
  ```json
  [
    {
      "course_id": "string",
      "title": "string",
      "description": "string",
      "cover_image": "string",
      "created_at": "string",
      "owner_id": "string"
    }
  ]
  ```
- **状态码**：
  - 200：获取成功
  - 401：未登录
  - 500：服务器错误

#### 4.2.2 创建课程

- **接口路径**：`POST /api/courses`
- **功能描述**：创建新课程
- **请求参数**：
  ```json
  {
    "title": "string",
    "description": "string",
    "cover_image": "string"
  }
  ```
- **响应参数**：
  ```json
  {
    "course_id": "string",
    "title": "string",
    "description": "string",
    "cover_image": "string",
    "created_at": "string",
    "owner_id": "string"
  }
  ```
- **状态码**：
  - 201：创建成功
  - 401：未登录
  - 500：服务器错误

#### 4.2.3 获取课程详情

- **接口路径**：`GET /api/courses/[courseId]`
- **功能描述**：获取指定课程的详情
- **请求参数**：无（需要携带JWT令牌）
- **响应参数**：
  ```json
  {
    "course_id": "string",
    "title": "string",
    "description": "string",
    "cover_image": "string",
    "created_at": "string",
    "owner_id": "string"
  }
  ```
- **状态码**：
  - 200：获取成功
  - 401：未登录
  - 404：课程不存在
  - 500：服务器错误

### 4.3 章节管理接口

#### 4.3.1 获取章节列表

- **接口路径**：`GET /api/course-chapters?courseId=xxx`
- **功能描述**：获取指定课程的章节列表
- **请求参数**：
  - `courseId`：课程ID（必填）
- **响应参数**：
  ```json
  [
    {
      "id": "string",
      "course_id": "string",
      "title": "string",
      "category_id": "string",
      "chapter_number": 1,
      "created_at": "string"
    }
  ]
  ```
- **状态码**：
  - 200：获取成功
  - 401：未登录
  - 500：服务器错误

#### 4.3.2 创建章节

- **接口路径**：`POST /api/course-chapters`
- **功能描述**：创建新章节
- **请求参数**：
  ```json
  {
    "course_id": "string",
    "title": "string",
    "category_id": "string",
    "chapter_number": 1
  }
  ```
- **响应参数**：
  ```json
  {
    "id": "string",
    "course_id": "string",
    "title": "string",
    "category_id": "string",
    "chapter_number": 1,
    "created_at": "string"
  }
  ```
- **状态码**：
  - 201：创建成功
  - 401：未登录
  - 500：服务器错误

#### 4.3.3 更新章节

- **接口路径**：`PUT /api/course-chapters/[chapterId]`
- **功能描述**：更新指定章节的信息
- **请求参数**：
  ```json
  {
    "title": "string",
    "category_id": "string",
    "chapter_number": 1
  }
  ```
- **响应参数**：
  ```json
  {
    "id": "string",
    "course_id": "string",
    "title": "string",
    "category_id": "string",
    "chapter_number": 1,
    "created_at": "string"
  }
  ```
- **状态码**：
  - 200：更新成功
  - 401：未登录
  - 404：章节不存在
  - 500：服务器错误

#### 4.3.4 删除章节

- **接口路径**：`DELETE /api/course-chapters/[chapterId]`
- **功能描述**：删除指定章节
- **请求参数**：无
- **响应参数**：
  ```json
  {
    "success": true
  }
  ```
- **状态码**：
  - 200：删除成功
  - 401：未登录
  - 404：章节不存在
  - 500：服务器错误

### 4.4 授权管理接口

#### 4.4.1 创建课程授权

- **接口路径**：`POST /api/courses/[courseId]/users/[userId]/authorizations`
- **功能描述**：为指定用户授权指定课程
- **请求参数**：
  ```json
  {
    "start_date": "2023-01-01",
    "end_date": "2023-12-31",
    "status": "active"
  }
  ```
- **响应参数**：
  ```json
  {
    "id": "string",
    "user_id": "string",
    "course_id": "string",
    "start_date": "2023-01-01",
    "end_date": "2023-12-31",
    "status": "active",
    "created_at": "string",
    "updated_at": "string"
  }
  ```
- **状态码**：
  - 201：创建成功
  - 401：未登录
  - 500：服务器错误

#### 4.4.2 获取课程授权列表

- **接口路径**：`GET /api/courses/[courseId]/users/[userId]/authorizations`
- **功能描述**：获取指定用户对指定课程的授权列表
- **请求参数**：无
- **响应参数**：
  ```json
  [
    {
      "id": "string",
      "user_id": "string",
      "course_id": "string",
      "start_date": "2023-01-01",
      "end_date": "2023-12-31",
      "status": "active",
      "created_at": "string",
      "updated_at": "string"
    }
  ]
  ```
- **状态码**：
  - 200：获取成功
  - 401：未登录
  - 500：服务器错误

## 5. 核心业务规则

### 5.1 用户规则

1. **用户注册规则**：
   - 用户名必须唯一
   - 密码长度至少为6位
   - 手机号必须符合格式要求

2. **用户权限规则**：
   - 普通用户只能访问自己创建的课程和授权的课程
   - 管理员可以访问所有课程和用户信息
   - 只有课程所有者才能对课程进行编辑和删除操作

### 5.2 课程规则

1. **课程创建规则**：
   - 课程标题不能为空
   - 课程描述最多为1000个字符
   - 每个用户创建的课程数量没有限制

2. **课程访问规则**：
   - 课程所有者可以随时访问自己的课程
   - 授权用户可以在授权期限内访问课程
   - 未授权用户无法访问课程内容

3. **课程状态规则**：
   - 课程可以设置为"显示"或"隐藏"
   - 隐藏的课程只有所有者可以访问
   - 显示的课程可以被授权用户访问

### 5.3 章节规则

1. **章节创建规则**：
   - 章节标题不能为空
   - 每个课程可以创建多个章节
   - 章节必须关联到特定的课程

2. **章节排序规则**：
   - 章节可以通过chapter_number字段进行排序
   - 章节排序可以随时调整
   - 章节排序必须唯一

3. **章节分类规则**：
   - 章节可以关联到特定的分类
   - 一个分类可以包含多个章节
   - 章节分类必须关联到特定的课程

### 5.4 授权规则

1. **授权创建规则**：
   - 只有课程所有者才能创建授权
   - 授权必须指定开始日期和结束日期
   - 授权状态默认为"active"

2. **授权状态规则**：
   - "active"：授权有效
   - "expired"：授权已过期
   - "revoked"：授权已撤销

3. **授权过期规则**：
   - 系统会自动检查授权是否过期
   - 过期的授权状态会自动更新为"expired"
   - 过期的授权用户无法访问课程

## 6. 关键算法实现

### 6.1 密码加密算法

```typescript
// src/lib/password.ts
import { scryptSync, randomBytes, timingSafeEqual } from 'crypto';

/**
 * 密码加密函数
 * @param password 原始密码
 * @returns 加密后的密码字符串
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hashed = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hashed}`;
}

/**
 * 密码验证函数
 * @param password 原始密码
 * @param hash 加密后的密码
 * @returns 验证结果
 */
export function verifyPassword(password: string, hash: string): boolean {
  const [salt, key] = hash.split(':');
  const hashedBuffer = scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  return timingSafeEqual(hashedBuffer, keyBuffer);
}
```

### 6.2 会话管理算法

```typescript
// src/lib/server-session.ts
import { cookies } from 'next/headers';
import { getSupabaseServiceClient } from './supabase';

/**
 * 获取会话用户信息
 * @returns 会话用户信息或null
 */
export async function getSessionUser() {
  try {
    // 从cookie中获取session token
    const cookieStore = cookies();
    const sessionToken = cookieStore.get('session_token')?.value;
    
    if (!sessionToken) {
      return null;
    }
    
    // 使用服务端Supabase客户端验证token
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from('users')
      .select('user_id, user_name, avatar_url')
      .eq('session_token', sessionToken)
      .single();
    
    if (error || !data) {
      return null;
    }
    
    return {
      userId: data.user_id,
      userName: data.user_name,
      avatarUrl: data.avatar_url
    };
  } catch (error) {
    console.error('获取会话用户失败:', error);
    return null;
  }
}
```

### 6.3 媒体上传算法

系统使用腾讯云COS和VOD服务进行媒体上传，核心流程如下：

1. **获取上传签名**：前端请求后端获取上传签名
2. **初始化上传**：使用签名调用腾讯云API初始化上传
3. **分片上传**：将大文件分成多个分片进行上传
4. **完成上传**：所有分片上传完成后，调用API完成上传
5. **媒体处理**：对上传的视频进行转码和截图处理
6. **更新数据库**：将媒体信息保存到数据库

## 7. 数据传递机制

### 7.1 前端到后端的数据传递

1. **API请求**：前端通过fetch或axios发送HTTP请求到后端API
2. **请求格式**：使用JSON格式传递数据
3. **认证方式**：使用JWT令牌进行认证，令牌存储在cookie中
4. **错误处理**：统一处理HTTP错误和业务错误

### 7.2 后端到数据库的数据传递

1. **ORM框架**：使用Supabase客户端进行数据库操作
2. **数据验证**：在后端进行数据验证，确保数据完整性
3. **事务处理**：对复杂操作使用事务，确保数据一致性
4. **查询优化**：使用索引和优化查询语句，提高查询性能

### 7.3 服务间的数据传递

1. **内部API调用**：服务间通过内部API进行通信
2. **事件驱动**：使用事件驱动架构处理异步操作
3. **消息队列**：对耗时操作使用消息队列，提高系统响应速度

## 8. 业务逻辑扩展点

### 8.1 新功能扩展

1. **课程评论功能**：可以扩展课程评论功能，允许用户对课程进行评论和评分
2. **课程推荐功能**：可以基于用户行为和兴趣推荐相关课程
3. **学习进度跟踪**：可以跟踪用户的学习进度，记录观看历史
4. **在线考试功能**：可以在课程中添加在线考试，评估学习效果

### 8.2 性能优化扩展

1. **缓存机制**：可以添加缓存层，减少数据库访问次数
2. **CDN加速**：可以使用CDN加速静态资源和媒体文件的访问
3. **数据库优化**：可以对数据库进行分区、索引优化等操作
4. **异步处理**：可以将耗时操作异步化，提高系统响应速度

### 8.3 安全扩展

1. **API限流**：可以添加API限流机制，防止恶意请求
2. **数据加密**：可以对敏感数据进行加密存储
3. **审计日志**：可以添加审计日志，记录关键操作
4. **安全扫描**：可以定期进行安全扫描，发现和修复安全漏洞

## 9. 总结

本系统采用了清晰的业务逻辑设计，通过模块化的架构实现了在线教育平台的核心功能。系统具有良好的扩展性和可维护性，可以根据业务需求随时进行功能扩展和性能优化。系统的业务规则和算法实现确保了数据的安全性和一致性，为用户提供了良好的使用体验。