# API 手册

## 概述
项目以 Next.js Route Handlers 提供 JSON API，后台页面通过 `fetch()` 调用。

## 认证方式
使用 Cookie（旧 session cookie + JWT cookie 兼容）。服务端通过 `getSessionUser()` 解析会话信息。

---

## 接口列表

### auth

#### [POST] /api/auth/login
**描述:** 用户名/密码登录，写入会话 Cookie。

#### [GET] /api/auth/me
**描述:** 获取当前会话用户信息（必要时补全头像/昵称）。

---

### home

#### [GET] /api/home/config
**描述:** 拉取当前用户的首页配置。

#### [POST] /api/home/config
**描述:** 保存首页配置，并创建配置版本。

#### [GET] /api/home/versions
**描述:** 获取配置版本列表。

---

### cases

#### [GET] /api/cases/search
**描述:** 检索当前会话用户的已发布案例（`status=published`）。

**请求参数:**
| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| q | string | 否 | 关键词（匹配 `user_name` 或 `title`） |
| limit | number | 否 | 返回数量（默认10，最大20） |

**响应:**
```json
{
  "data": [
    {
      "id": "uuid",
      "title": "标题",
      "content": "正文",
      "images": ["https://..."],
      "user_name": "学员名",
      "user_avatar": "https://...",
      "created_at": "2026-01-27T..."
    }
  ]
}
```

### learning-progress

#### [GET] /api/learning-progress/courses
**描述:** 获取当前教师可查看学习进度的课程；配置的超级管理员可获取全部课程。

#### [POST] /api/learning-progress/report（OOTD 后端）
**描述:** OOTD 小程序后端接收学生播放位置并写入共享 Supabase。使用 OOTD App Session Bearer token，不由本管理后台提供该写接口。

#### [GET] /api/courses/[courseId]/learning-progress
**描述:** 教师查看课程学习概览和授权学生摘要。仅课程所有者可访问；配置 `LEARNING_PROGRESS_SUPER_ADMIN_USER_IDS` 的用户可跨课程访问。

**请求参数:** `page`、`pageSize`、`q`（学生姓名搜索）。

#### [GET] /api/courses/[courseId]/users/[userId]/learning-progress
**描述:** 教师查看某个有效授权学生的逐视频进度明细。仅课程所有者可访问；配置的超级管理员可跨课程访问。
