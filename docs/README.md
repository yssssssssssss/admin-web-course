# 可为AI美学 - 课程管理后台

## 项目简介

可为AI美学课程管理后台是一个基于 Next.js 16.0.3 开发的现代化课程管理系统，用于管理课程、章节、视频内容、课程授权、案例、社区活动和动态内容等。

### 核心功能

- **用户认证**：登录、注销、用户信息管理
- **课程管理**：创建、编辑、删除课程，支持课程上架/下架
- **章节管理**：创建、编辑、删除章节分类，支持拖拽排序
- **视频管理**：上传、编辑、删除视频，支持视频转码处理
- **课程授权**：管理课程授权用户，查看授权历史
- **案例管理**：创建、编辑、删除案例
- **社区活动管理**：创建、编辑、删除社区活动
- **动态内容管理**：管理社区动态内容
- **首页配置**：配置首页英雄区、品牌模块、学生展示等内容
- **拖拽排序**：支持章节分类和视频的拖拽排序
- **视频转码**：自动处理非MP4格式视频转码，支持转码状态查询和管理

### 视频转码功能详解

视频转码功能是本项目的核心功能之一，用于将非MP4格式的视频转换为MP4格式，以确保视频能够在各种设备上正常播放。

#### 转码流程
1. **视频上传**：用户上传视频到腾讯云点播
2. **转码触发**：系统自动检测视频格式，非MP4格式自动触发转码
3. **转码处理**：腾讯云点播服务进行视频转码
4. **状态更新**：系统实时查询转码状态并更新
5. **转码完成**：转码完成后，视频可以正常播放

#### 转码状态
- **未转码**：视频未经过转码处理
- **转码中**：视频正在转码中
- **转码完成**：视频转码成功
- **转码失败**：视频转码失败

#### 转码管理
- 支持手动触发转码
- 支持查看转码进度
- 支持转码历史记录
- 支持转码失败重试

### 技术栈

- **前端框架**：Next.js 16.0.3 (App Router)
- **UI 框架**：React 19.2.0
- **样式方案**：Tailwind CSS 4
- **后端服务**：Supabase
- **视频处理**：腾讯云点播
- **文件存储**：腾讯云 COS
- **开发语言**：TypeScript 5
- **HTTP 客户端**：Axios 1.13.2
- **图标库**：Lucide React 0.555.0
- **视频播放器**：TCPlayer.js 5.3.4, Video.js 8.23.4
- **富文本编辑器**：Quill 2.0.3
- **SDK**：腾讯云 SDK 4.1.144, COS SDK 2.15.4, VOD SDK 1.7.1-beta.1
- **认证**：JWT 9.0.3
- **数据处理**：DOMpurify 3.3.1, jsdom 27.3.0

## 快速开始

### 环境要求

- Node.js >= 20.0.0
- npm >= 10.0.0

### 安装依赖

```bash
npm install
```

### 配置环境变量

1. 创建 `.env` 文件
2. 复制 `.env.example` 内容到 `.env`（如果存在）
3. 配置必要的环境变量（参考配置文件章节）

### 开发模式

```bash
npm run dev
```

访问 [http://localhost:3000](http://localhost:3000) 查看应用。

### 构建生产版本

```bash
npm run build
```

### 启动生产服务器

```bash
npm start
```

**注意**：生产服务器将在端口 8004 上启动。

## 项目结构

```
src/
├── app/                    # Next.js App Router 应用目录
│   ├── (dashboard)/        # 仪表板路由组
│   │   ├── cases/          # 案例管理页面
│   │   ├── community/      # 社区活动管理页面
│   │   ├── course-authorization/ # 课程授权页面
│   │   ├── course-catalog/ # 课程目录管理页面
│   │   ├── feeds/          # 动态内容管理页面
│   │   ├── home/           # 首页配置页面
│   │   ├── settings/       # 设置页面
│   │   └── layout.tsx      # 仪表板布局
│   ├── api/                # API 路由
│   │   ├── activity/       # 活动相关 API
│   │   ├── auth/           # 认证相关 API
│   │   ├── cases/          # 案例相关 API
│   │   ├── catalog/        # 目录相关 API
│   │   ├── cos/            # COS 相关 API
│   │   ├── course-chapters/ # 课程章节相关 API
│   │   ├── courses/        # 课程相关 API
│   │   ├── download/       # 下载相关 API
│   │   ├── feeds/          # 动态内容相关 API
│   │   ├── home/           # 首页配置相关 API
│   │   ├── tencent/        # 腾讯云相关 API
│   │   ├── tencent-vod/    # 腾讯云点播相关 API
│   │   ├── test/           # 测试相关 API
│   │   ├── upload-cover/   # 封面上传相关 API
│   │   ├── uploads/        # 上传相关 API
│   │   ├── user/           # 用户相关 API
│   │   ├── users/          # 用户管理相关 API
│   │   └── videos/         # 视频相关 API
│   ├── login/              # 登录页面
│   ├── globals.css         # 全局样式
│   ├── layout.tsx          # 根布局
│   └── page.tsx            # 首页
├── components/             # React 组件
│   ├── auth/               # 认证组件
│   ├── dashboard/          # 仪表板组件
│   └── videos/             # 视频管理组件
├── lib/                    # 工具库
│   ├── services/           # 服务层
│   ├── cos.ts              # COS 配置
│   ├── jwt.ts              # JWT 相关工具
│   ├── password.ts         # 密码处理
│   ├── server-session.ts   # 服务器会话管理
│   ├── session.ts          # 客户端会话管理
│   ├── supabase.ts         # Supabase 配置
│   └── tencent.ts          # 腾讯云配置
├── styles/                 # 样式文件
├── types/                  # TypeScript 类型定义
└── utils/                  # 通用工具函数
```

## API接口文档

案例、活动、授权管理列表使用从 1 起算的 `page` 和 `pageSize`（最大 50）。响应提供 `data` 数组和 `pagination`，其中包含 `page`、`pageSize`、`total` 和 `totalPages`。页码超过末页时返回最后一页。接口仅对当前登录账号可见。升级前请核对 [P09 迁移、调用方兼容和回退说明](./performance/P09.md)。

### 活动相关 API
- `GET /api/activity/list` 默认每页 20 条，`published=1` 仅查询已发布活动。完整列表的 `version` 用于移动操作。
- `POST /api/activity/create` 在当前账号的全部活动末尾追加。
- `POST /api/activity/update/[id]` 更新内容。排序请使用专用接口。
- `POST /api/activity/delete/[id]` 删除当前账号的活动及关联详情。
- `POST /api/activity/sort` 提交 `id`、绝对序号 `rank`、`version` 和 `pageSize`，成功直接返回目标页，冲突返回 409。兼容旧客户端的完整顺序与原序号快照。
- `GET /api/activity/community` - 获取社区活动列表
- `GET /api/activity/community/[id]` - 获取单个社区活动
- `POST /api/activity/community` - 创建社区活动
- `PUT /api/activity/community/[id]` - 更新社区活动
- `DELETE /api/activity/community/[id]` - 删除社区活动

### 认证相关 API
- `POST /api/auth/login` - 用户登录
- `POST /api/auth/logout` - 用户登出
- `GET /api/auth/me` - 获取当前用户信息
- `GET /api/auth/wechat/qrcode?appId=app1` 为所选小程序创建独立扫码场景。返回的 `appId` 是真实微信 AppID，`expiresIn` 为取码后的剩余秒数。
- `GET /api/auth/wechat/status` 用同一配置编号和经过 URL 编码的 `scene` 查询状态。登录成功后写入会话，账号归属不符返回 403。见 [P11 扫码登录测试和上线核查](./performance/P11.md)。

### 案例相关 API
- `GET /api/cases/list` 默认每页 10 条摘要，置顶优先，未置顶中待审核优先。
- `GET /api/cases/[id]` 读取当前账号案例的完整编辑内容。
- `POST /api/cases/create` - 创建案例
- `PUT /api/cases/update/[id]` - 更新案例
- `DELETE /api/cases/delete/[id]` - 删除案例
- `POST /api/cases/reject/[id]` - 拒绝案例

### 目录相关 API
- `GET /api/catalog/courses` - 获取课程目录
- `GET /api/catalog/chapters` - 获取章节列表
- `GET /api/catalog/lessons` - 获取课程列表

### COS 相关 API
- `POST /api/cos/upload-cover` - 上传封面图片

### 课程章节相关 API
- `GET /api/course-chapters` - 获取课程章节列表
- `GET /api/course-chapters/chapter-names` - 获取章节名称列表
- `GET /api/course-chapters/[chapterId]` - 获取单个章节信息

### 课程相关 API
- `GET /api/courses` - 获取课程列表
- `GET /api/courses/[courseId]` - 获取单个课程信息
- `GET /api/courses/[courseId]/chapters` - 获取课程章节
- `GET /api/courses/[courseId]/chapters_category` - 获取课程章节分类
- `GET /api/courses/[courseId]/users` 返回当前小程序的授权管理分页对象，每页默认 20 人，`q` 按姓名或手机号片段查询。以最新记录显示授权状态。
- `POST /api/courses/[courseId]/users` 提交 `user_id` 添加未授权学员。成功返回 `success` 和 `count`，重复添加返回 409。
- `POST /api/courses/[courseId]/chapters/[chapterId]` - 更新章节信息
- `POST /api/courses/[courseId]/chapters/[chapterId]/transcode` - 视频转码
- `GET /api/courses/[courseId]/users/[userId]/authorizations` 获取当前账号可管理的课程授权快照 `versions`。
- `PUT /api/courses/[courseId]/users/[userId]/authorizations` 提交 `courses`、`expected`、`status`、`start_date`、`end_date`。课程数组须包含当前课程，`expected` 按所选课程 ID 传快照值，原先无记录时传 `null`。多课程仅支持 `active`，部分无权限或快照过期时整批失败。撤销使用 `revoked`。
- `DELETE /api/courses/[courseId]/users/[userId]/authorizations` 删除该学员在当前课程的所有授权记录，页面使用 `If-Match` 防止并发覆盖。

### 下载相关 API
- `GET /api/download?fileId=...` 校验登录、课程及小程序归属后跳转至有效期 300 秒的 VOD MP4 地址。旧 `url` 必须精确命中已登记章节，并匹配腾讯云返回的资源。自定义文件名不再透传，下载行为由 CDN 的响应头控制。
  - 只在专用下载域名已启用[腾讯云点播 Key 防盗链](https://cloud.tencent.com/document/product/266/14047)后配置 `TENCENT_VOD_DOWNLOAD_HOST` 和 `TENCENT_VOD_DOWNLOAD_KEY`。域名须匹配媒体接口返回的 HTTPS 地址，媒体应独占目录。不要直接切换现有播放域名的策略。未配置返回 503，不回退到原代理。

### 学习进度 API
- `GET /api/learning-progress/courses` 获取可见课程。
- `GET /api/courses/[courseId]/learning-progress` 返回课程汇总及学生列表。参数 `q` 仅筛选学生，`page` 从 1 开始，`pageSize` 默认 20，最多 100。
- `GET /api/courses/[courseId]/users/[userId]/learning-progress` 获取单个学生的章节明细。概览和明细都依据最新一条课程授权判断有效性。

### 动态内容相关 API
- `GET /api/feeds?view=summary` 获取分类、数量和排序异常标记。
- `GET /api/feeds?view=recent&categoryId=...` 返回最近分析的 30 条摘要，手动排序改用 `view=manual`。下一页传入已加载数量 `offset` 和返回的 `version`。409 时重新加载首批。
- `GET /api/feeds?view=detail&categoryId=...&id=...` 获取含提示词的单条详情。全分类待分析 ID 使用 `view=targets` 与 `categoryId` 获取。
- `PATCH /api/feeds` 通过 `action=move`、`categoryId`、`id`、`targetId`、`after` 和手动视图的 `version` 保存移动。排序修复用 `action=repair` 和 `categoryId`。上架状态提交 `id` 和 `status`。旧 GET 写入接口已关闭。
- `POST /api/feeds` 使用 `action=append`、`category_id` 和 `img_url` 追加图片。批量分析通过 `POST /api/feeds/analyze` 提交 `feedId`、`batchCategory` 和 `force`，需要先核对[数据库依赖和异常处理](./performance/P05-P08.md)。

### 首页配置相关 API
- `GET /api/home/config` - 获取首页配置
- `POST /api/home/config` 保存编辑器的 `config` 并切换到新版本，最近 3 个版本保留。
- `GET /api/home/versions` 只返回版本 ID、备注和创建时间。通过 `GET /api/home/versions/[id]` 按需预览。
- `POST /api/home/versions` 用 `config` 和 `note` 创建具名版本。
- `POST /api/home/versions/[id]/apply` 直接切换当前版本并返回对应配置。通过 `POST /api/home/versions/[id]/delete` 删除非当前版本。
- 首页写入请求携带 `expectedVersion`，首次保存为 `null`。并发冲突返回 409。成功时读取 `versionId` 和 `versions` 刷新页面。

### 腾讯云相关 API
- `POST /api/tencent/apply-upload` - 申请上传
- `POST /api/tencent/commit-upload` - 提交上传
- `POST /api/tencent/callback` - 腾讯云回调
- `POST /api/tencent/media-info` - 获取媒体信息
- `POST /api/tencent/process-media` - 处理媒体
- `POST /api/tencent/query-transcoding-status` - 查询转码状态
- `POST /api/tencent/update-cover` - 更新封面
- `POST /api/tencent/upload-signature` - 获取上传签名

### 腾讯云点播相关 API
- `POST /api/tencent-vod/apply-upload` - 申请上传
- `POST /api/tencent-vod/commit-upload` - 提交上传
- `POST /api/tencent-vod/describe-media-infos` - 获取媒体信息

### 测试相关 API
- `GET /api/test/session` - 测试会话

### 上传相关 API
- `POST /api/upload-cover` - 上传封面
- `POST /api/uploads/cos` - COS 上传

### 用户相关 API
- `POST /api/user/avatar` - 更新用户头像
- `GET /api/user/session` - 获取用户会话

### 用户管理相关 API
- `GET /api/users/search` - 搜索用户

### 视频相关 API
- `GET /api/videos` - 获取视频列表
- `GET /api/videos/[id]` - 获取单个视频信息

## 配置文件

### 环境变量

复制 `.env.example` 为 `.env.local`（或在部署环境设置同名环境变量），并配置以下环境变量：

```env
# Supabase 配置
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# 腾讯云配置（VOD/COS 等服务共用同一套密钥）
TENCENT_SECRET_ID=your-tencent-secret-id
TENCENT_SECRET_KEY=your-tencent-secret-key
TENCENT_REGION=ap-guangzhou
TENCENT_SUB_APP_ID=
TENCENT_PROCEDURE_NAME=

# 腾讯云 COS 配置
TENCENT_COS_BUCKET=your-cos-bucket
TENCENT_COS_REGION=ap-guangzhou
```

**注意**：不要把真实密钥提交到 Git 仓库（`.env*` 已默认加入忽略规则）。



## 开发指南

### 代码风格

- 使用 TypeScript 编写所有代码
- 遵循 ESLint 规则
- 使用 Tailwind CSS 进行样式开发
- 组件命名采用 PascalCase
- 函数命名采用 camelCase
- 文件命名采用 kebab-case
- 路由命名采用 RESTful 风格

### 组件开发

```typescript
/**
 * 示例组件
 * @param {Object} props - 组件属性
 * @param {string} props.title - 标题
 * @param {React.ReactNode} props.children - 子组件
 * @returns {React.ReactElement} 组件渲染结果
 */
export function ExampleComponent({
  title,
  children
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="example-component">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="example-content">
        {children}
      </div>
    </div>
  );
}
```

### API 开发

```typescript
/**
 * 示例 API 路由
 * @param {Request} request - 请求对象
 * @returns {Response} 响应对象
 */
export async function GET(request: Request) {
  try {
    // 业务逻辑
    return Response.json({
      success: true,
      data: { message: 'Hello World' }
    });
  } catch (error) {
    console.error('API 错误:', error);
    return Response.json(
      { success: false, error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
```

### 目录结构规范

- **app/**: 存放 Next.js App Router 页面和 API 路由
- **components/**: 存放可复用的 React 组件
- **lib/**: 存放工具函数、服务和配置
- **styles/**: 存放全局样式和自定义样式
- **types/**: 存放 TypeScript 类型定义

### 状态管理

- 客户端状态：使用 React Hooks (useState, useContext, useReducer)
- 服务端状态：使用 Next.js Server Components 和 React Query (如果需要)
- 表单状态：使用 React Hooks 或表单库 (如 React Hook Form)

### 数据获取

- 服务端数据获取：使用 Next.js Server Components 和 `fetch` API
- 客户端数据获取：使用 Axios 或 `fetch` API
- API 调用：通过封装的服务层调用

### 错误处理

- 客户端错误：使用 try-catch 和错误边界
- API 错误：返回标准化的错误响应
- 全局错误处理：使用 Next.js Error Boundaries 和全局错误处理组件



## 部署

### 一键发布

当前项目已内置一键发布脚本，默认发布到：

- 服务器：`43.136.100.201`
- 目录：`/var/www/admin-web`
- PM2 进程：`admin-web`
- 健康检查：`/login`

执行方式：

```bash
npm run deploy:prod
```

或：

```bash
./deploy.sh
```

脚本流程为：本地构建 → 打包 standalone 产物 → 上传服务器 → 远端创建备份目录 → 切换到新版本 → 使用 root PM2 重启 `admin-web` → 健康检查失败自动回滚。

### 本地构建验证

```bash
npm install
npm run build
```

### 服务器部署

1. **上传项目文件**：
   - 上传完整项目结构（特别是 `src` 目录）
   - 或使用预构建方案（仅上传 `.next`、`public` 和配置文件）

2. **安装依赖**：
   ```bash
   npm install
   ```

3. **配置环境变量**：
   ```bash
   # 创建 .env 文件并配置必要的环境变量
   vim .env
   ```

4. **构建项目**：
   ```bash
   npm run build
   ```

5. **启动应用**：
   ```bash
   npm start
   ```

### 预构建部署方案

1. **本地构建**：
   ```bash
   npm run build
   ```

2. **上传文件**：
   - `.next/` 目录
   - `public/` 目录
   - `package.json` 和 `package-lock.json`
   - `next.config.ts`
   - `postcss.config.mjs`
   - `.env.production`

3. **服务器部署**：
   ```bash
   npm install --production
   npm start
   ```

### 常见部署问题

#### 错误：Couldn't find any `pages` or `app` directory

**原因**：Next.js 找不到必要的应用程序目录

**解决方法**：
1. 确保完整上传 `src` 目录及其所有子目录
2. 验证目录结构：`ls -la /path/to/project/src/`
3. 确保 `src/app` 目录存在且包含必要的页面文件

#### 错误：Module not found (模块找不到)

**原因**：构建过程中找不到导入的组件或库文件

**解决方法**：
1. 检查所有必要的组件文件是否存在
2. 重新上传完整的 `src` 目录
3. 确保上传过程中没有错误或中断
4. 重新尝试构建：`npm run build`

#### 错误：环境变量配置错误

**原因**：缺少必要的环境变量或配置不正确

**解决方法**：
1. 检查 `.env` 文件是否存在
2. 验证所有必要的环境变量是否配置正确
3. 确保环境变量名称与代码中使用的一致

#### 错误：腾讯云/COS/VOD 配置错误

**原因**：腾讯云相关服务配置不正确

**解决方法**：
1. 验证腾讯云密钥、区域等配置是否正确
2. 检查相关服务是否已开通
3. 确保 API 权限配置正确



## 安全最佳实践

1. **环境变量管理**：
   - 不要将敏感信息硬编码到代码中
   - 使用 `.env` 文件管理环境变量
   - 确保 `.env` 文件不会被提交到版本控制
   - 不同环境使用不同的环境变量文件（如 `.env.development`, `.env.production`）

2. **API 安全**：
   - 实现适当的身份验证和授权
   - 验证所有输入数据，防止 SQL 注入和 XSS 攻击
   - 使用 HTTPS 协议
   - 实现适当的速率限制
   - 对敏感数据进行加密

3. **依赖安全**：
   - 定期更新依赖包
   - 运行 `npm audit` 检查安全漏洞
   - 及时修复安全警告
   - 只使用受信任的依赖包

4. **数据库安全**：
   - 使用强密码
   - 限制数据库访问权限
   - 定期备份数据库
   - 实现适当的数据库角色和权限

5. **腾讯云服务安全**：
   - 使用最小权限原则配置腾讯云 API 密钥
   - 定期轮换 API 密钥
   - 配置适当的 COS 存储桶权限
   - 配置适当的 VOD 访问控制

6. **代码安全**：
   - 遵循安全编码规范
   - 定期进行代码审计
   - 使用 ESLint 安全插件
   - 避免使用不安全的函数和库

## 维护

### 定期更新

```bash
# 更新依赖
npm update

# 检查安全漏洞
npm audit

# 修复安全漏洞
npm audit fix
```

### 代码质量

```bash
# 运行 ESLint
npm run lint

# 运行 TypeScript 检查
npx tsc --noEmit
```

### 日志管理

- 定期检查应用日志
- 监控错误和异常
- 优化性能瓶颈

### 备份策略

- 定期备份数据库
- 定期备份配置文件
- 定期备份上传的视频和图片文件

### 性能优化

[方案](./performance/PLAN.md) · [执行清单](./performance/TODO.md) · [P12 与首轮隔离验收](./performance/P12.md)

- 优化数据库查询
- 优化 API 响应时间
- 优化前端渲染性能
- [图片加载、原图预览与 Ubuntu 打包检查](./performance/P10.md)
- 优化视频资源

### 版本管理

- 使用语义化版本控制
- 定期发布新版本
- 维护版本变更日志

## 贡献指南

1. ** Fork 仓库**
2. **创建分支**：
   ```bash
   git checkout -b feature/your-feature
   ```
3. **安装依赖**：
   ```bash
   npm install
   ```
4. **开发功能**：
   - 遵循代码风格规范
   - 编写清晰的代码注释
   - 确保功能完整
5. **测试功能**：
   - 运行 ESLint 检查
   - 运行 TypeScript 检查
   - 确保构建成功
   ```bash
   npm run lint
   npx tsc --noEmit
   npm run build
   ```
6. **提交更改**：
   ```bash
   git commit -m 'Add some feature' # 使用清晰的提交信息
   ```
7. **推送分支**：
   ```bash
   git push origin feature/your-feature
   ```
8. **创建 Pull Request**：
   - 填写清晰的 PR 描述
   - 关联相关的 Issue
   - 等待代码审查
   - 根据审查意见进行修改
   - 合并 PR

## 许可证

MIT License

## 联系方式

- 项目负责人：[可为AI美学团队]
- 技术支持：[support@koweiai.com]

## 致谢

感谢所有为项目做出贡献的开发者和用户！

## 相关文档

- **详细部署指南**：`UBUNTU_DEPLOYMENT_GUIDE.md`
- **视频上传优化**：`README_VIDEO_UPLOADER.md`
- **项目架构文档**：`docs/` 目录下的相关文档
