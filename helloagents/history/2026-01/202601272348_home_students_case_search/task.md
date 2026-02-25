# 任务清单: 首页优秀学员关联案例检索

目录: `helloagents/history/2026-01/202601272348_home_students_case_search/`

---

## 1. cases API
- [√] 1.1 新增已发布案例检索接口 `src/app/api/cases/search/route.ts`（仅当前会话用户，status=published）

## 2. home-config UI
- [√] 2.1 在 `src/app/(dashboard)/home/HomeConfigClient.tsx` 的「优秀学员」模块增加搜索框与结果列表
- [√] 2.2 选择案例后自动新增学员卡片并填充 avatar/name/title/remark(images)/caseId

## 3. 预览渲染
- [√] 3.1 在 `src/app/(dashboard)/home/HomeConfigClient.tsx` 预览区展示 title 与 images

## 4. 类型定义
- [√] 4.1 扩展 `src/types/home.ts` 的 `StudentItem`（title/images/caseId 可选）

## 5. 验证
- [√] 5.1 执行 `npm run lint`（仓库存在历史 warning；本次改动未新增）
- [√] 5.2 执行 `npx tsc -p tsconfig.json --noEmit`
- [-] 5.3 执行 `npm run build`（当前环境无法访问 Google Fonts，`next/font/google` 拉取失败）

