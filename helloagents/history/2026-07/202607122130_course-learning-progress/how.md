# 技术设计: 课程学习进度追踪

## 技术方案

### 核心技术

- Next.js 16 App Router Route Handlers
- TypeScript 5
- Supabase PostgreSQL（服务端使用现有 service role 客户端）
- React 19 教师后台页面
- 微信小程序原生 `<video>` 事件和本地缓存

### 实现要点

1. 小程序只在播放中每 60 秒、暂停、结束、切换视频和页面退出时请求上报接口；不得直接把 `timeupdate` 高频事件发送到服务端。
2. 上报 payload 只使用 `courseId`、`videoId`、`currentTime`、`duration`；服务端从令牌获取 `userId`，按 `currentTime / duration * 100` 计算百分比并限制在 0～100。
3. 进度摘要按 `(user_id, course_id, video_id)` 唯一键通过 PostgreSQL 函数原子 UPSERT：`max_progress_percent` 只增不减；`last_position_seconds` 保存最近位置；`completed` 在百分比达到 95 时置为 true；`last_viewed_at` 记录最近上报时间。
4. 教师统计基于有效授权学生与课程视频的笛卡尔集合左连接进度表，确保“无记录”也能显示为未开始；课程平均进度以“有效授权学生数 × 当前课程视频数”为分母。
5. 上报接口通过适配器解析小程序现有短期令牌。若小程序当前没有可验证令牌，先增加独立的登录换 token 接口，不能接收任意 `user_id` 作为身份依据。

## 架构设计

```mermaid
flowchart LR
    Mini[微信小程序播放器] -->|60秒/关键事件| Ingest[OOTD Express 进度上报 API]
    Ingest --> Auth[OOTD App Session 验证]
    Ingest --> Grant[课程授权校验]
    Ingest --> DB[(Supabase progress summary)]
    Teacher[教师后台] --> Overview[课程概览 API]
    Teacher --> Detail[学生明细 API]
    Overview --> DB
    Detail --> DB
    Overview --> Grant
    Detail --> Grant
```

## 架构决策 ADR

### ADR-001: 进度由小程序采集、后台服务端保存
**上下文:** 播放位置只在小程序播放器中可见；让小程序直接写数据库会暴露高权限凭据并绕过统一校验。
**决策:** 小程序负责采集和节流，OOTD Express API 负责身份、授权、计算和持久化，Next.js 教师后台只读取聚合结果。
**理由:** 权限边界清晰，数据库凭据不下发，便于后续更换客户端和统一审计。
**替代方案:** 小程序直连 Supabase → 拒绝原因：需要复杂 RLS、无法复用现有服务端权限逻辑，且容易把客户端输入当成可信状态。
**影响:** 需要小程序增加少量接入代码，并在微信后台配置 API 合法域名。

### ADR-002: 只存进度摘要，不存播放事件明细
**上下文:** 教师需要当前学习状态，不需要逐秒行为分析；高频事件明细会扩大存储和查询成本。
**决策:** 每个学生/课程/视频只保留一行摘要，并使用 UPSERT。
**理由:** 满足首版需求，减少写入、清理和隐私风险。
**替代方案:** 写入 `learning_events` 事件表 → 拒绝原因：首版无行为分析需求，复杂度和成本不匹配。
**影响:** 无法回放完整观看轨迹；如未来需要，再单独增加事件表而不破坏摘要表。

## API设计

### POST `/api/learning-progress/report`

- **认证:** OOTD `Authorization: Bearer <app-session-token>`；后台管理 Cookie 不用于小程序上报。
- **请求:**

```json
{
  "courseId": "uuid",
  "videoId": "uuid",
  "currentTime": 312.5,
  "duration": 600
}
```
- **响应:**

```json
{
  "progress": {
    "percent": 52.08,
    "completed": false,
    "lastPositionSeconds": 312.5,
    "lastViewedAt": "2026-07-12T12:00:00.000Z"
  }
}
```

- **错误:** `401` 令牌无效，`403` 无课程授权，`404` 课程/视频不存在或不属于课程，`422` 播放参数非法。

### GET `/api/courses/[courseId]/learning-progress`

- **认证:** 现有管理端会话。
- **权限:** 当前用户必须是课程所有者；配置 `LEARNING_PROGRESS_SUPER_ADMIN_USER_IDS` 的用户可跨课程查看。
- **响应:** 课程总视频数、授权学生数、已开始人数、已完成视频数、平均进度，以及可分页学生摘要。

### GET `/api/courses/[courseId]/users/[userId]/learning-progress`

- **认证:** 现有管理端会话。
- **权限:** 课程所有者 + 学生在有效授权范围内。
- **响应:** 按课程视频顺序返回每个视频的 `percent/completed/lastPositionSeconds/lastViewedAt`，无记录项返回 `percent: 0, completed: false`。

## 数据模型

迁移脚本建议创建 `course_learning_progress`（最终外键目标以“内容主表核验”任务为准）：

```sql
create table public.course_learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(user_id) on delete cascade,
  course_id uuid not null references public.courses(course_id) on delete cascade,
  video_id uuid not null,
  max_progress_percent numeric(5,2) not null default 0,
  last_position_seconds numeric(10,2) not null default 0,
  completed boolean not null default false,
  last_viewed_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  unique (user_id, course_id, video_id),
  check (max_progress_percent >= 0 and max_progress_percent <= 100),
  check (last_position_seconds >= 0)
);

create index idx_learning_progress_course_user
  on public.course_learning_progress (course_id, user_id);
create index idx_learning_progress_course_video
  on public.course_learning_progress (course_id, video_id);
create index idx_learning_progress_last_viewed
  on public.course_learning_progress (course_id, last_viewed_at desc);
```

## 安全与性能

- 服务端永远从令牌解析 `user_id`，忽略客户端传入的用户身份字段。
- 上报前检查视频属于课程、学生拥有有效授权且当前日期在授权范围内。
- 校验 UUID、有限数值、`duration > 0`、`0 <= currentTime <= duration`；拒绝异常超大 payload。
- 单行 UPSERT 天然接受重复请求；数据库函数使用 `greatest` 和布尔 OR 原子保留最高进度与完成状态。
- 客户端每 60 秒一次上报；暂停/结束/退出立即上报；失败时指数退避并限制重试次数。
- 概览接口分页返回学生，避免一次加载全部学生；统计查询使用索引和必要的聚合，禁止在浏览器直连 service role。
- 日志只记录请求结果和错误类型，不记录令牌原文；进度接口不返回手机号等无关 PII。

## 测试与部署

- API 单元/集成验证：认证、授权、参数边界、幂等、最高进度不回退、95% 完成阈值、无记录左连接。
- 后台冒烟：课程概览、学生筛选/分页、学生视频明细、无权限 403、空状态和错误提示。
- 小程序联调：60 秒节流、关键事件补报、断网缓存/恢复、重复请求、页面切换。
- 部署顺序：先执行数据库迁移和 API 灰度，再发布后台页面，最后发布小程序；确认微信 API 合法域名和令牌配置。
- 上线后从结构化日志观察上报成功率、401/403/422 比例、数据库 UPSERT 错误和教师查询耗时；首版不引入新的监控组件。
