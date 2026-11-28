# 架构设计

## 总体架构
```mermaid
flowchart TD
    B[浏览器/后台UI] --> N[Next.js App Router]
    N -->|fetch| A[Next.js API Routes]
    A --> S[Supabase]
    A --> C[Tencent COS]
```

## 技术栈
- **前端:** Next.js（App Router）+ React + Tailwind CSS
- **后端:** Next.js Route Handlers（同仓库 API）
- **数据:** Supabase（Postgres）
- **存储:** Tencent COS（上传经由服务端签名/转发）

## 核心流程
```mermaid
sequenceDiagram
    participant U as User
    participant UI as HomeConfigClient
    participant API as Next API Routes
    participant DB as Supabase

    U->>UI: 输入关键词搜索案例
    UI->>API: GET /api/cases/search?q=...
    API->>DB: 查询 cases(user_id,status=published)
    DB-->>API: 返回匹配结果
    API-->>UI: { data: [...] }
    U->>UI: 选择某案例
    UI->>UI: 填充优秀学员卡片字段并预览
```

## 重大架构决策
| adr_id | title | date | status | affected_modules | details |
|--------|-------|------|--------|------------------|---------|
| ADR-001 | 小程序采集、服务端保存学习进度 | 2026-07-12 | ✅已采纳 | 小程序、学习进度 API、教师后台 | [方案设计](../history/2026-07/202607122130_course-learning-progress/how.md#adr-001-进度由小程序采集后台服务端保存) |
| ADR-002 | 只保存进度摘要 | 2026-07-12 | ✅已采纳 | 学习进度 API、Supabase | [方案设计](../history/2026-07/202607122130_course-learning-progress/how.md#adr-002-只存进度摘要不存播放事件明细) |
