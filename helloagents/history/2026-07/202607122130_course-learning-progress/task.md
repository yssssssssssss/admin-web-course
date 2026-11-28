# 任务清单: 课程学习进度追踪

目录: `helloagents/history/2026-07/202607122130_course-learning-progress/`

> 依赖说明：本仓库未包含微信小程序代码。小程序任务需要在对应仓库执行；当前仓库先提供 API 契约、认证适配和后台实现。执行前必须确认小程序实际使用的内容主表和登录令牌。

## 1. 前置核验与方案冻结
- [√] 1.1 确认 OOTD 小程序课程播放页使用 `course_chapters`，进度绑定 `course_chapters.id`，验证 why.md#需求-学生上报视频播放进度-场景-播放中定时上报
- [√] 1.2 确认 OOTD 使用 HMAC App Session Bearer token；上报接口复用现有服务端验证并禁止以请求体 `user_id` 作为身份，依赖 1.1
- [?] 1.3 确认历史数据来源（本地缓存、旧接口日志或无数据），决定是否生成一次性导入文件，依赖 1.2
> 备注: 当前仓库和已读文档没有历史播放记录，需小程序仓库或日志提供证据。

## 2. 数据库与共享类型
- [√] 2.1 新增 `docs/learning-progress.sql`，创建 `course_learning_progress`、唯一约束、检查约束和查询索引，验证 why.md#需求-学生上报视频播放进度-场景-播放中定时上报
- [√] 2.2 按 `course_chapters` 补齐 `video_id` 外键，并增加原子 UPSERT 函数和 `updated_at` 更新，依赖 1.1 和 2.1
- [√] 2.3 在 `src/types/learning-progress.ts` 定义上报请求、摘要、课程概览和学生明细类型，依赖 1.1
- [√] 2.4 在生产数据库执行迁移，验证表、索引、RLS、函数权限及 REST 只读查询，依赖 2.2
> 备注: 2026-07-13 已完成生产迁移；PostgREST 查询返回 HTTP 200，新表当前为 0 条记录。

## 3. 小程序认证与上报 API
- [√] 3.1 复用 OOTD `resolveProtectedRouteAuth` 验证 App Session Bearer token，验证 why.md#需求-学生上报视频播放进度-场景-播放中定时上报，依赖 1.2
- [√] 3.2 在 OOTD `server.js` 实现 payload 校验、身份解析、视频归属与有效授权校验，依赖 2.3 和 3.1
- [√] 3.3 通过 `upsert_course_learning_progress` 实现百分比计算、95% 完成判定、最高进度不回退和单行原子 UPSERT，依赖 2.1
- [√] 3.4 为 OOTD 上报接口增加 UUID/数值校验、速率限制和 401/403/404/422 响应，依赖 3.2 和 3.3

## 4. 教师查询 API
- [√] 4.1 在 `src/lib/learning-progress-admin.ts` 实现课程所有权、可配置超级管理员和授权学生范围校验，验证 why.md#需求-教师查看课程学习概览-场景-查看自己拥有的课程
- [√] 4.2 新增 `src/app/api/courses/[courseId]/learning-progress/route.ts`，实现课程概览、学生摘要、分页和筛选，依赖 4.1
- [√] 4.3 新增 `src/app/api/courses/[courseId]/users/[userId]/learning-progress/route.ts`，实现学生视频明细和无记录补零，依赖 4.1
- [√] 4.4 对教师查询增加排序、分页参数校验和聚合查询性能检查，依赖 4.2 和 4.3

## 5. 教师后台页面
- [√] 5.1 新增 `src/app/(dashboard)/learning-progress/page.tsx` 和 `LearningProgressClient.tsx`，实现课程选择、课程总体统计和学生摘要列表，验证 why.md#需求-教师查看课程学习概览-场景-查看自己拥有的课程
- [√] 5.2 在 `LearningProgressClient.tsx` 实现学生搜索、完成率、已开始/未开始和最后学习时间，依赖 5.1
- [√] 5.3 在 `LearningProgressClient.tsx` 实现逐视频百分比、已完成状态、未开始状态和最后位置，依赖 5.1
- [√] 5.4 在 `src/components/dashboard/SideNav.tsx` 增加学习进度入口，并处理加载、空状态、错误和无权限状态，依赖 5.1
- [√] 5.5 使用横向滚动表格和响应式布局处理桌面窄屏与大量视频/学生，依赖 5.2 和 5.3

## 6. 小程序接入（外部仓库）
- [√] 6.1 在 OOTD `src/pages/class/player.vue` 增加本地进度状态，监听播放事件并按 60 秒节流上报，验证 why.md#需求-学生上报视频播放进度-场景-播放中定时上报
- [√] 6.2 在暂停、结束、切换视频和页面退出时立即补报，并通过 `learningProgressService` 保存有限长度本地队列，依赖 6.1
- [√] 6.3 复用 OOTD `authRequest` 注入 App Session Bearer token，处理上报失败并保留待发送记录，依赖 3.1 和 6.1
- [?] 6.4 在测试小程序中验证弱网、断网恢复、重复点击、拖动进度条和多次进入同一视频，依赖 6.2 和 6.3
> 备注: 微信小程序生产构建已通过，仍需开发者工具/真机行为验证。

## 7. 安全检查
- [√] 7.1 检查所有进度 API 不接受客户端 `user_id` 作为身份，且课程所有权/学生授权校验覆盖概览与明细接口
- [√] 7.2 检查令牌、手机号和其他 PII 不进入普通日志；确认 service role 只在服务端使用
- [√] 7.3 检查 SQL 约束、索引、请求大小限制和异常响应不泄露数据

## 8. 测试与验收
- [√] 8.1 管理后台通过 TypeScript、定向 ESLint 和 `next build --webpack`；OOTD 通过 `vue-tsc`、`node --check server.js` 和微信小程序生产构建
- [?] 8.2 API 集成测试：有效上报、无效令牌、无授权、错误视频、边界百分比、95% 阈值、重复请求和进度不回退
> 备注: 数据库迁移已完成，仍需受控测试账号、课程和授权数据。
- [√] 8.3 后台冒烟前置验证：页面构建、类型检查、路由收集、定向 lint 和生产表 REST 可读性均已通过；真实数据页面冒烟仍待测试数据。
- [?] 8.4 端到端联调：小程序播放 → API 上报 → Supabase 摘要 → 教师页面展示，核对时间和百分比
> 备注: 需要小程序测试包和可用数据库。
- [?] 8.5 记录上线前基线：上报成功率、API P95、数据库写入错误率和教师页面查询耗时
> 备注: 需要测试/预发布环境运行。

## 9. 文档与发布
- [√] 9.1 更新 `helloagents/wiki/data.md` 的学习进度表、索引和关联关系
- [√] 9.2 更新 `helloagents/wiki/api.md` 的小程序上报、教师概览和学生明细接口
- [√] 9.3 新增 `helloagents/wiki/modules/learning-progress.md`，记录小程序接入约定和权限边界
- [√] 9.4 更新 `docs/data-architecture.md`、`docs/sql.md` 或对应真实数据库文档，依赖 2.4
> 备注: 已更新文档，并于 2026-07-13 完成生产数据库迁移和只读验证。
- [√] 9.5 更新 `helloagents/CHANGELOG.md`，记录新功能、配置项、迁移和历史数据处理结论
- [?] 9.6 灰度发布顺序：数据库迁移 → API → 后台 → 小程序；上线后观察 24 小时指标，依赖 8.5
> 备注: 当前仅完成代码和文档，未执行发布。

## 执行总结

- 已完成当前仓库代码、数据库迁移脚本、教师后台、知识库同步、类型检查、全量 lint 和生产构建。
- 继续执行补充了超级管理员课程选择接口 `/api/learning-progress/courses` 和小程序接入文档 `docs/learning-progress-miniapp-integration.md`。
- 已在 OOTD 接入真实播放器、App Session 鉴权、Express 上报接口和断网队列，并同步 OOTD 知识库。
- 生产数据库迁移已完成，并通过 PostgREST 只读查询确认新表可用且当前无记录。
- 未完成项集中在受控写入测试、真机验证、端到端联调、应用发布和上线指标观察；数据库完成不等于整项功能已上线。

## 任务状态符号
- `[ ]` 待执行
- `[√]` 已完成
- `[X]` 执行失败
- `[-]` 已跳过
- `[?]` 待确认
