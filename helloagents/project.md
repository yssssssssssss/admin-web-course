# 项目技术约定

---

## 技术栈
- **核心:** Next.js 16 / React 19 / TypeScript 5
- **样式:** Tailwind CSS v4（配合 `src/app/globals.css` 的 token）
- **数据:** Supabase（服务端使用 `SUPABASE_SERVICE_ROLE_KEY`，客户端使用匿名密钥）
- **对象存储:** Tencent COS（经由 API 上传）

---

## 开发约定
- **路由:** App Router；页面放在 `src/app/**/page.tsx`
- **组件:** 默认 Server Components；仅在需要 hooks/浏览器 API 时使用 `'use client'`
- **导入:** 优先使用 `@/` alias；避免深层相对路径
- **命名:** 组件 PascalCase；函数 camelCase；配置类型集中在 `src/types`

---

## 错误与日志
- **API 约定:** 失败返回 `{ error: string }`，并设置合适的 HTTP status code
- **日志:** 服务端/路由使用 `console.error` 输出带前缀的错误（便于检索）

---

## 测试与流程
- **Lint:** `npm run lint`（仓库当前存在大量历史 warning；新增改动避免引入新的 warning）
- **类型检查:** `npx tsc -p tsconfig.json --noEmit`
- **构建:** `npm run build`（如使用 `next/font/google`，构建期需要可访问 Google Fonts）

