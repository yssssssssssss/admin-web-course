# 任务清单: 课程手动排序

目录: `helloagents/plan/202603091730_course-manual-sort/`

---

## 1. 数据迁移与排序源建立
- [ ] 1.1 审计生产 `courses` 表的真实字段使用情况（`course_id / id`、`owner_id / user_id`、`created_at` 完整性），形成迁移前检查结论，验证 why.md#需求-现网课程顺序兼容-场景-首次上线后不做拖拽
- [ ] 1.2 编写并执行 `courses.sort_number` 加列、历史回填、索引创建脚本，验证 why.md#需求-现网课程顺序兼容-场景-首次上线后不做拖拽
- [ ] 1.3 在灰度或测试环境比对迁移前后课程顺序，确认未拖拽时展示顺序不变，验证 why.md#需求-现网课程顺序兼容-场景-首次上线后不做拖拽

## 2. 课程查询与创建逻辑
- [√] 2.1 在 [src/app/api/courses/route.ts](/Users/heyunshen/future/onemorething/admin-web-course-2/src/app/api/courses/route.ts) 中将查询排序改为 `sort_number asc, created_at desc, course_id asc`，并补充 `sort_number` 返回字段，验证 why.md#需求-其他后台页面继承排序-场景-授权页与首页配置器自动继承排序
- [√] 2.2 在 [src/app/api/videos/route.ts](/Users/heyunshen/future/onemorething/admin-web-course-2/src/app/api/videos/route.ts) 中为新建课程分配 `max(sort_number)+1`，验证 why.md#需求-后台课程手动排序-场景-拖拽后持久化
- [√] 2.3 在 [src/types/course.ts](/Users/heyunshen/future/onemorething/admin-web-course-2/src/types/course.ts) 中补充 `sort_number` 类型，并清理页面内重复 Course 类型的偏差，验证 why.md#需求-其他后台页面继承排序-场景-授权页与首页配置器自动继承排序

## 3. 批量排序接口
- [√] 3.1 新增 `POST /api/courses/reorder` 路由（建议新建 `src/app/api/courses/reorder/route.ts`），实现 payload 校验、归属校验与单事务批量更新，验证 why.md#需求-后台课程手动排序-场景-拖拽后持久化
- [√] 3.2 为排序接口补充异常处理与回滚语义，确保不会出现部分课程成功、部分课程失败的状态，验证 why.md#需求-后台课程手动排序-场景-拖拽后持久化

## 4. 后台课程管理拖拽
- [√] 4.1 在 [src/app/(dashboard)/course-catalog/page.tsx](/Users/heyunshen/future/onemorething/admin-web-course-2/src/app/(dashboard)/course-catalog/page.tsx) 中新增课程级拖拽状态与受影响区间重排逻辑，验证 why.md#需求-后台课程手动排序-场景-拖拽后持久化
- [√] 4.2 在 [src/app/(dashboard)/course-catalog/page.tsx](/Users/heyunshen/future/onemorething/admin-web-course-2/src/app/(dashboard)/course-catalog/page.tsx) 左侧“我的课程”列表上接入原生 DnD 事件、乐观更新与失败回滚，验证 why.md#需求-后台课程手动排序-场景-拖拽后持久化
- [ ] 4.3 验证 [src/app/(dashboard)/course-authorization/page.tsx](/Users/heyunshen/future/onemorething/admin-web-course-2/src/app/(dashboard)/course-authorization/page.tsx) 与 [src/app/(dashboard)/home/HomeConfigClient.tsx](/Users/heyunshen/future/onemorething/admin-web-course-2/src/app/(dashboard)/home/HomeConfigClient.tsx) 能自动继承新顺序，验证 why.md#需求-其他后台页面继承排序-场景-授权页与首页配置器自动继承排序

## 5. 小程序联动
- [ ] 5.1 确认真实小程序课程列表的数据来源是本仓库 `/api/courses` 还是直连 Supabase REST，验证 why.md#需求-小程序端课程顺序一致-场景-小程序直接查询课程表
- [ ] 5.2 若小程序直连课程表或独立后端，在对应仓库/服务中将课程查询排序改为 `sort_number asc, created_at desc`，验证 why.md#需求-小程序端课程顺序一致-场景-小程序直接查询课程表
- [ ] 5.3 确认首页“王牌产品”卡片继续由 `photoWall.slides` 驱动，不引入自动重排副作用，验证 why.md#需求-小程序端课程顺序一致-场景-小程序首页王牌产品卡片

## 6. 安全检查
- [√] 6.1 对排序接口执行输入验证、权限校验、重复课程 ID 检查与异常 payload 检查
- [√] 6.2 检查拖拽失败回滚与接口失败提示，避免后台显示顺序与数据库顺序不一致

## 7. 文档更新
- [ ] 7.1 更新 [helloagents/wiki/data.md](/Users/heyunshen/future/onemorething/admin-web-course-2/helloagents/wiki/data.md) 中 `courses` 表排序字段说明
- [ ] 7.2 更新 [helloagents/wiki/api.md](/Users/heyunshen/future/onemorething/admin-web-course-2/helloagents/wiki/api.md) 中课程查询与排序接口说明
- [ ] 7.3 更新 [docs/sql.md](/Users/heyunshen/future/onemorething/admin-web-course-2/docs/sql.md) 与相关对接文档中的课程排序描述

## 8. 测试
- [ ] 8.1 执行后台冒烟测试：课程列表初始顺序、新建课程默认末尾、拖拽排序持久化、授权页继承排序
- [ ] 8.2 执行首页配置器冒烟测试：已上架课程下拉顺序与课程管理一致，卡片应用课程功能正常
- [ ] 8.3 执行小程序联动测试：课程列表顺序正确，首页王牌产品卡片顺序不被课程排序改动

---

## 任务状态符号
- `[ ]` 待执行
- `[√]` 已完成
- `[X]` 执行失败
- `[-]` 已跳过
- `[?]` 待确认
