# 技术设计: 课程手动排序

## 技术方案

### 核心技术
- Next.js Route Handlers
- React 19 + 原生 HTML5 Drag and Drop
- Supabase / Postgres
- 单事务批量更新（优先 RPC，其次单 SQL）

### 实现要点
- 在 `courses` 表新增 `sort_number`，把课程排序从“创建时间副作用”升级为“显式业务字段”。
- 上线前对历史数据做一次回填，按当前线上顺序生成稳定的 `sort_number`，确保默认显示不变。
- `GET /api/courses` 统一改为按 `sort_number asc, created_at desc, course_id asc` 返回，后台多个页面自动继承。
- 课程管理页仅在 `drop` 时提交变更，且只提交受影响区间的课程，避免高频无效写入。
- 服务端批量排序接口用单事务完成更新，禁止逐条请求或逐条 SQL。

## 架构设计
```mermaid
flowchart TD
    A[课程管理页拖拽课程] --> B[前端本地重排受影响区间]
    B --> C[调用批量排序接口]
    C --> D[服务端校验课程归属与payload]
    D --> E[单事务更新courses.sort_number]
    E --> F[GET /api/courses 按sort_number返回]
    F --> G[课程管理页]
    F --> H[课程授权页]
    F --> I[首页配置器已上架课程选择器]
    F --> J[小程序课程列表/服务端]
```

## 架构决策 ADR

### ADR-20260309-01: 使用显式排序字段而不是继续依赖 created_at
**上下文:** 当前课程顺序由 `created_at desc` 决定。它适合“最新优先”，不适合“运营可控排序”，也无法持久化拖拽结果。  
**决策:** 为 `courses` 增加 `sort_number`，并让课程查询以 `sort_number` 为主排序键。  
**理由:** 复杂度最低，查询成本稳定，兼容现有数据结构，便于后台和小程序共享排序源。  
**替代方案:** 前端本地排序 → 拒绝原因: 刷新丢失、跨端不一致。  
**替代方案:** 继续只按 `created_at` → 拒绝原因: 无法支撑人工排序。  
**影响:** 需要一次数据迁移和课程创建逻辑补写排序值。

### ADR-20260309-02: 批量排序接口采用单事务，而不是逐条 PATCH
**上下文:** 项目中章节排序已存在多次 PATCH 的实现，但该方式网络往返多、失败处理重、对排序这种高频操作不经济。  
**决策:** 课程排序采用单次提交、单事务写入。优先通过 Postgres RPC 或单 SQL 处理全部变更。  
**理由:** 性能更好，失败回滚简单，避免部分成功部分失败。  
**替代方案:** 前端逐条调用 `/api/courses/[courseId]` → 拒绝原因: 请求数与排序跨度线性增长。  
**影响:** 需要新增排序专用 API 或在集合路由中增加批量排序能力。

### ADR-20260309-03: 前端拖拽使用原生 DnD，不引入第三方拖拽库
**上下文:** “我的课程”是后台桌面侧栏，交互简单，主要目标是低成本稳定实现。  
**决策:** 使用原生 HTML5 Drag and Drop，实现课程列表拖拽。  
**理由:** 不增加包体，不引入 hydration 额外负担，维护成本最低。  
**替代方案:** `dnd-kit` / `react-beautiful-dnd` → 拒绝原因: 当前收益不足以覆盖依赖成本。  
**影响:** 如未来需要移动端手势拖拽，再评估升级方案。

## API设计

### [修改] GET /api/courses
- **目的:** 统一课程顺序输出，后台各页面与小程序可共用
- **排序规则:** `sort_number asc nulls last` → `created_at desc` → `course_id asc`
- **响应补充字段:**
```json
[
  {
    "course_id": "uuid",
    "title": "课程标题",
    "description": "课程简介",
    "cover_image": "https://...",
    "created_at": "2026-03-09T09:00:00.000Z",
    "owner_id": "uuid",
    "onshow": true,
    "is_free": false,
    "sort_number": 3
  }
]
```
- **兼容要求:** 继续保留 `user_id / owner_id` 分支兼容逻辑，仅调整排序规则与返回字段。

### [新增] POST /api/courses/reorder
- **目的:** 批量提交课程排序结果
- **请求:**
```json
{
  "updates": [
    { "course_id": "uuid-a", "sort_number": 3 },
    { "course_id": "uuid-b", "sort_number": 4 }
  ]
}
```
- **服务端校验:**
  - `updates` 不能为空
  - 每个 `course_id` 必须归属于当前登录用户
  - `sort_number` 必须为正整数
  - 推荐限制单次更新数量，避免异常 payload
- **响应:**
```json
{
  "success": true,
  "updated": 2
}
```
- **实现建议:** Route Handler 内调用 RPC `reorder_courses_for_owner(owner_uuid, updates_json)`，在数据库中一次性完成更新。

### [修改] POST /api/videos
- **目的:** 新建课程时分配默认排序值
- **写入规则:** `sort_number = 当前用户课程 max(sort_number) + 1`
- **效果:** 新建课程默认排在末尾，避免再次打破人工排序。

## 数据模型

### courses 排序字段
```sql
alter table public.courses
  add column if not exists sort_number integer;

-- 生产执行前需先确认真实归属字段是 owner_id 还是 user_id。
-- 以下为 owner_id 版本示意；若生产仍使用 user_id，则替换分区字段即可。
with ranked as (
  select
    course_id,
    row_number() over (
      partition by owner_id
      order by created_at desc nulls last, course_id asc
    ) as rn
  from public.courses
  where owner_id is not null
)
update public.courses c
set sort_number = ranked.rn
from ranked
where c.course_id = ranked.course_id
  and (c.sort_number is null or c.sort_number = 0);

alter table public.courses
  alter column sort_number set default 0;

create index if not exists idx_courses_owner_sort
  on public.courses(owner_id, sort_number, created_at desc);
```

### 批量更新建议
```sql
-- 推荐封装为 RPC，在事务内更新。
-- payload 示例: [{"course_id":"...","sort_number":2}, ...]
update public.courses as c
set sort_number = u.sort_number
from jsonb_to_recordset($1::jsonb) as u(course_id uuid, sort_number integer)
where c.course_id = u.course_id
  and c.owner_id = $2::uuid;
```

### 结构审计要求
- 上线前必须确认生产环境中 `courses` 的真实主键与归属字段使用情况：
  - `course_id` 是否稳定作为业务主键
  - `owner_id` 是否为唯一真实归属字段
  - 是否仍存在 `user_id` 数据分支
- 若生产仍混用 `user_id`，则需为该字段分支提供同等迁移与索引方案。

## 安全与性能
- **安全:**
  - 排序接口必须校验当前用户只能更新自己的课程。
  - 拒绝空 payload、重复 `course_id`、非法 `sort_number`。
  - 保持现有鉴权方式，未登录直接返回 401。
- **性能:**
  - 查询侧使用 `(owner_id, sort_number, created_at desc)` 索引。
  - 写入侧使用单事务批量更新，避免逐条 PATCH。
  - 前端仅在 `drop` 时提交，`dragover` 不做业务写入。
  - 仅提交受影响区间内发生变化的课程，避免全量重排。
  - 原生 DnD 替代第三方库，减少依赖和运行时开销。

## 测试与部署
- **测试:**
  - 验证迁移后未拖拽时，课程列表顺序与当前线上一致。
  - 验证新建课程默认排在末尾。
  - 验证拖拽排序后刷新保持一致。
  - 验证课程授权页、首页配置器课程下拉自动继承排序。
  - 验证小程序若走 `GET /api/courses?onshow=true`，无需额外 UI 改动即可继承新顺序。
  - 验证小程序若直连 Supabase REST，更新排序参数后顺序正确。
- **部署:**
  1. 生产前审计 `courses` 表结构与样本数据。
  2. 先执行加列、回填、建索引迁移。
  3. 再发布后端读接口与创建逻辑。
  4. 最后发布后台拖拽 UI。
  5. 若小程序直连课程表，协调同步上线其查询排序修改。

## 小程序联动策略
- **场景 A: 小程序走本仓库 `/api/courses?onshow=true`**
  - 小程序无需改排序逻辑，只要继续消费接口返回列表即可。
  - 若小程序前端有课程类型定义，可选补充 `sort_number` 字段，但不是必须。
- **场景 B: 小程序直连 Supabase REST / 独立后端**
  - 必须修改其课程查询语句，将排序从 `created_at desc` 改为 `sort_number asc, created_at desc`。
  - 建议同时将 `sort_number` 加入 `select`，便于排查线上顺序问题。
- **说明:** 首页“王牌产品”卡片顺序由 `home-config.photoWall.slides` 保存，不由课程表顺序驱动，因此本次不建议让其自动跟随课程排序变化。
