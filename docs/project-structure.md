# 项目全文件说明文档

## 1. 项目概述

本项目是一个基于Next.js框架开发的在线教育平台管理系统，使用Supabase作为数据库，主要实现了课程管理、章节管理、用户授权等核心功能。系统采用了现代化的前后端分离架构，前端使用React组件，后端通过API路由处理请求。

## 2. 项目目录结构

### 2.1 根目录结构

```
┌─────────────────────────────────────────────────────────────────┐
│                          项目根目录                              │
├─────────────────┬─────────────────┬─────────────────┬───────────┤
│  docs/          │  src/           │  public/        │  package.json │
│  (文档目录)     │  (源代码目录)   │  (静态资源目录)  │  (项目配置文件) │
└─────────────────┴─────────────────┴─────────────────┴───────────┘
```

### 2.2 src目录详细结构

```
src/
├── app/                      # Next.js应用目录
│   ├── api/                  # API路由目录
│   │   ├── auth/             # 认证相关API
│   │   ├── catalog/          # 课程目录相关API
│   │   ├── cos/              # 腾讯云COS相关API
│   │   ├── course-chapters/  # 课程章节相关API
│   │   ├── courses/          # 课程相关API
│   │   ├── download/         # 下载相关API
│   │   ├── tencent/          # 腾讯云相关API
│   │   ├── tencent-vod/      # 腾讯云VOD相关API
│   │   ├── test/             # 测试相关API
│   │   ├── upload-cover/     # 封面上传API
│   │   ├── user/             # 用户相关API
│   │   ├── users/            # 用户管理API
│   │   └── videos/           # 视频相关API
│   ├── course-authorization/ # 课程授权页面
│   ├── course-catalog/       # 课程目录页面
│   ├── login/                # 登录页面
│   ├── favicon.ico           # 网站图标
│   ├── globals.css           # 全局样式
│   ├── layout.tsx            # 布局组件
│   └── page.tsx              # 首页
├── components/               # 通用组件目录
│   ├── auth/                 # 认证相关组件
│   └── videos/               # 视频相关组件
├── lib/                      # 工具库目录
│   ├── services/             # 业务服务目录
│   ├── password.ts           # 密码处理工具
│   ├── server-session.ts     # 服务端会话管理
│   ├── session.ts            # 客户端会话管理
│   ├── supabase.ts           # Supabase客户端配置
│   └── tencent.ts            # 腾讯云服务配置
└── types/                    # 类型定义目录
    ├── catalog.ts            # 目录相关类型
    ├── course.ts             # 课程相关类型
    └── crypto-browserify.d.ts # 加密库类型声明
```

## 3. 主要文件功能说明

### 3.1 应用配置文件

#### 3.1.1 package.json

**功能**：项目配置文件，定义了项目的依赖、脚本命令、版本信息等。

**关键配置**：
- Next.js框架依赖
- Supabase客户端依赖
- 腾讯云SDK依赖
- 开发和构建脚本

### 3.2 src/app目录

#### 3.2.1 layout.tsx

**功能**：应用的根布局组件，定义了全局的HTML结构、元数据和通用样式。

**关键代码片段**：
```typescript
// 定义应用的根布局
export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <head>
        <title>在线教育平台管理系统</title>
        <meta name="description" content="在线教育平台管理系统" />
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body>
        {children}
      </body>
    </html>
  )
}
```

#### 3.2.2 page.tsx

**功能**：应用的首页组件，展示系统的主要功能入口。

#### 3.2.3 globals.css

**功能**：全局样式文件，定义了应用的基础样式和通用组件样式。

### 3.3 src/app/api目录

#### 3.3.1 auth/login/route.ts

**功能**：用户登录API，验证用户名和密码，返回JWT令牌。

**请求方法**：POST
**请求参数**：username, password
**响应**：包含token和user信息的JSON对象

#### 3.3.2 auth/logout/route.ts

**功能**：用户登出API，销毁当前会话。

**请求方法**：POST
**响应**：成功或失败的JSON对象

#### 3.3.3 auth/me/route.ts

**功能**：获取当前登录用户信息API。

**请求方法**：GET
**响应**：当前用户的详细信息

#### 3.3.4 courses/route.ts

**功能**：课程管理API，提供课程的创建、查询、更新、删除功能。

**请求方法**：GET, POST, PUT, DELETE
**响应**：课程列表或单个课程信息

#### 3.3.5 course-chapters/route.ts

**功能**：章节管理API，提供章节的创建、查询、更新、删除功能。

**请求方法**：GET, POST, PUT, DELETE
**响应**：章节列表或单个章节信息

#### 3.3.6 tencent-vod/目录

**功能**：腾讯云VOD相关API，提供视频上传、转码、管理等功能。

**主要文件**：
- apply-upload/route.ts：申请视频上传
- commit-upload/route.ts：提交视频上传
- describe-media-infos/route.ts：获取媒体信息

### 3.4 src/app/course-authorization目录

#### 3.4.1 page.tsx

**功能**：课程授权管理页面，展示课程列表和授权用户信息。

#### 3.4.2 components/目录

**主要组件**：
- AuthorizationHistoryModal.tsx：授权历史模态框
- CourseAuthorizationModal.tsx：课程授权模态框
- CourseSidebar.tsx：课程侧边栏组件
- UserAddModal.tsx：添加用户模态框
- UserTable.tsx：用户表格组件

### 3.5 src/app/course-catalog目录

**功能**：课程目录管理页面，用于管理课程的章节和内容。

### 3.6 src/components目录

#### 3.6.1 auth/LoginForm.tsx

**功能**：登录表单组件，提供用户名和密码输入功能。

#### 3.6.2 videos/目录

**主要组件**：
- ChapterEditModal.tsx：章节编辑模态框
- ChapterEditModalNew.tsx：新章节编辑模态框
- CourseCreateModal.tsx：课程创建模态框
- CourseList.tsx：课程列表组件
- VideoEditModal.tsx：视频编辑模态框
- VideoUploadModal.tsx：视频上传模态框

### 3.7 src/lib目录

#### 3.7.1 password.ts

**功能**：密码处理工具，提供密码加密和验证功能。

**关键代码片段**：
```typescript
// 密码加密函数
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hashed = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hashed}`;
}

// 密码验证函数
export function verifyPassword(password: string, hash: string): boolean {
  const [salt, key] = hash.split(':');
  const hashedBuffer = scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  return timingSafeEqual(hashedBuffer, keyBuffer);
}
```

#### 3.7.2 server-session.ts

**功能**：服务端会话管理，用于验证用户身份和获取用户信息。

#### 3.7.3 supabase.ts

**功能**：Supabase客户端配置，提供公共客户端和服务端客户端。

**关键代码片段**：
```typescript
// 创建Supabase客户端
const createSupabaseClient = (key: string): SupabaseClient => {
  try {
    // 检查参数有效性
    if (!supabaseUrl) {
      throw new Error('Supabase URL未配置');
    }
    if (!key || key.length < 10) {
      throw new Error('Supabase密钥未配置或无效');
    }
    
    const client = createClient(supabaseUrl, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
    return client;
  } catch (error) {
    // 错误处理...
  }
};
```

#### 3.7.4 tencent.ts

**功能**：腾讯云服务配置，提供腾讯云COS和VOD的相关功能。

#### 3.7.5 services/chapterService.ts

**功能**：章节服务，封装了章节相关的业务逻辑。

### 3.8 src/types目录

#### 3.8.1 catalog.ts

**功能**：目录相关类型定义，包括CourseMeta、CourseChapter、CourseLesson等类型。

**关键类型定义**：
```typescript
export type CourseMeta = {
  id: string
  owner_id: string
  title: string
  description?: string | null
  cover_image?: string | null
  category?: string | null
  space_id?: string | null
  created_at?: string | null
}

export type CourseChapter = {
  id: string
  course_id: string
  title: string
  category_id?: string | null
  chapter_number?: number | null
  created_at?: string | null
}

export type CourseLesson = {
  id: string
  course_id: string
  chapter_id?: string | null
  title: string
  description?: string | null
  cover_image?: string | null
  video_url?: string | null
  duration?: number | null
  vod_file_id?: string | null
  transcode_status?: string | null
  created_at?: string | null
}
```

#### 3.8.2 course.ts

**功能**：课程相关类型定义，包括Course类型。

**关键类型定义**：
```typescript
export type Course = {
  course_id: string
  title: string
  description?: string | null
  cover_image?: string | null
  video_url?: string | null
  vod_file_id?: string | null
  transcode_status?: string | null
  category?: string | null
  duration?: number | null
  created_at?: string | null
  space_id?: string | null
  owner_id?: string | null
  onshow?: boolean | null
}
```

## 4. 关键文件依赖关系

### 4.1 API路由依赖关系

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  API路由        │     │  服务层         │     │  数据层         │
│  (route.ts)     │────▶│  (lib/*.ts)     │────▶│  (Supabase)     │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

### 4.2 页面组件依赖关系

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  页面组件       │     │  通用组件       │     │  API服务        │
│  (page.tsx)     │────▶│  (components/)  │────▶│  (fetch/axios)  │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

### 4.3 核心依赖链

```
login/route.ts → server-session.ts → supabase.ts → Supabase Database
courses/route.ts → supabase.ts → Supabase Database
course-chapters/route.ts → supabase.ts → Supabase Database
```

## 5. 项目技术栈

| 技术/框架 | 版本 | 用途 | 核心文件 |
|---------|-----|-----|---------|
| Next.js | 13+ | 前端框架 | src/app/layout.tsx |
| React | 18+ | UI库 | src/components/ |
| TypeScript | 5+ | 类型系统 | src/types/ |
| Supabase | 2+ | 数据库和认证 | src/lib/supabase.ts |
| 腾讯云VOD | - | 视频处理 | src/lib/tencent.ts |
| CSS Modules | - | 样式管理 | src/app/globals.css |

## 6. 开发和构建流程

### 6.1 开发环境搭建

1. 安装依赖：`npm install`
2. 配置环境变量：创建`.env.local`文件，配置Supabase和腾讯云相关参数
3. 启动开发服务器：`npm run dev`
4. 访问应用：http://localhost:3000

### 6.2 构建流程

1. 构建生产版本：`npm run build`
2. 启动生产服务器：`npm start`
3. 部署到生产环境：根据实际部署环境配置

### 6.3 测试流程

1. 运行单元测试：`npm run test`
2. 运行集成测试：`npm run test:e2e`
3. 代码质量检查：`npm run lint`

## 7. 项目配置文件

### 7.1 .env.local

**功能**：本地环境配置文件，包含敏感信息和环境变量。

**主要配置项**：
```
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
TENCENT_SECRET_ID=your-tencent-secret-id
TENCENT_SECRET_KEY=your-tencent-secret-key
TENCENT_REGION=ap-guangzhou
TENCENT_SUB_APP_ID=
TENCENT_PROCEDURE_NAME=
TENCENT_COS_BUCKET=your-cos-bucket
TENCENT_COS_REGION=ap-guangzhou
```

### 7.2 next.config.js

**功能**：Next.js配置文件，定义了应用的构建和运行时配置。

### 7.3 tsconfig.json

**功能**：TypeScript配置文件，定义了TypeScript的编译选项和类型检查规则。

## 8. 代码质量和安全

### 8.1 代码质量

1. **TypeScript类型检查**：确保代码类型安全
2. **ESLint**：检查代码风格和潜在问题
3. **Prettier**：自动格式化代码，保持一致的代码风格
4. **单元测试**：确保核心功能的正确性

### 8.2 安全措施

1. **密码加密**：使用scrypt算法加密用户密码
2. **JWT认证**：使用JSON Web Token进行用户认证
3. **API权限控制**：验证用户身份和权限
4. **环境变量保护**：敏感信息存储在环境变量中
5. **输入验证**：对所有用户输入进行验证，防止注入攻击

## 9. 项目扩展和维护

### 9.1 新功能扩展

1. **添加新API**：在src/app/api目录下创建新的路由文件
2. **添加新页面**：在src/app目录下创建新的页面组件
3. **添加新组件**：在src/components目录下创建新的组件
4. **添加新类型**：在src/types目录下添加新的类型定义

### 9.2 代码维护

1. **定期更新依赖**：使用`npm update`更新依赖包
2. **修复安全漏洞**：定期检查和修复安全漏洞
3. **优化性能**：对慢查询和性能瓶颈进行优化
4. **完善文档**：及时更新文档，保持文档与代码同步

### 9.3 常见问题排查

1. **数据库连接问题**：检查Supabase配置和网络连接
2. **API调用失败**：查看控制台错误信息，检查API路由和参数
3. **视频上传失败**：检查腾讯云配置和网络连接
4. **权限问题**：检查用户角色和权限设置

## 10. 总结

本项目采用了现代化的技术栈和架构设计，具有良好的扩展性和可维护性。系统实现了在线教育平台的核心功能，包括用户认证、课程管理、章节管理、授权管理等。通过详细的文档说明，可以帮助开发人员快速了解项目结构和功能，便于后续的开发和维护工作。

项目的核心优势在于：
1. 清晰的模块化设计，便于功能扩展
2. 完整的API文档，便于前后端协作
3. 严格的类型检查，提高代码质量
4. 完善的安全措施，保护用户数据安全
5. 良好的代码组织，便于维护和升级

通过本项目的学习和实践，可以深入了解Next.js、React、TypeScript、Supabase等现代Web技术的应用，为构建更复杂的Web应用打下坚实的基础。
