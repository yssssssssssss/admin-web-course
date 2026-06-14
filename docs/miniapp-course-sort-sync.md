# 小程序课程排序同步方案

## 目标

后台已为 `courses` 表引入 `sort_number` 作为课程顺序的唯一业务排序字段。

从这一版开始，课程列表的标准顺序不再是“按创建时间倒序”，而是：

1. `sort_number` 升序
2. `created_at` 降序（仅作为兜底）

这意味着：
- 后台“我的课程”拖拽后的顺序会持久化到数据库。
- 小程序若要与后台保持一致，也必须按同样的规则读取课程列表。

## 先确认你们是哪种接入方式

### 方案 A：小程序走本项目接口

典型特征：
- 小程序调用的是本项目的 `GET /api/courses?onshow=true`
- 或者调用的是由本项目包装后的后端服务

### 方案 B：小程序直连 Supabase REST / 独立后端

典型特征：
- 小程序或小程序后端直接请求 `/rest/v1/courses`
- 查询语句里自己带 `order=created_at.desc`

## 方案 A 怎么改

### 结论

通常不需要改课程排序逻辑。

因为本项目后端已经会统一按以下顺序返回课程：
- `sort_number asc`
- `created_at desc`

### 你们只需要检查两件事

1. 小程序前端拿到课程列表后，是否又自己按 `created_at` 做了一次二次排序  
如果有，删掉这段本地排序代码，直接使用接口返回顺序。

2. 小程序本地是否缓存了课程列表  
如果有缓存，发版后建议清一次课程缓存，避免继续显示旧顺序。

### 推荐验收

1. 后台拖拽课程顺序
2. 小程序重新进入课程列表页
3. 课程顺序应与后台一致

## 方案 B 怎么改

### 结论

必须改查询语句。

如果你们还在使用 `created_at desc`，小程序看到的仍然会是旧顺序，不会反映后台拖拽结果。

### 原查询示例

```http
GET /rest/v1/courses?select=course_id:id,title,description,cover_image,onshow
  &user_id=eq.{userId}
  &onshow=eq.true
  &order=created_at.desc
```

### 新查询示例

```http
GET /rest/v1/courses?select=course_id:id,title,description,cover_image,onshow,sort_number,created_at
  &user_id=eq.{userId}
  &onshow=eq.true
  &order=sort_number.asc,created_at.desc
```

### 必改点

1. `select` 中补上 `sort_number`
2. `order` 改成 `sort_number.asc,created_at.desc`
3. 小程序前端不要再本地按 `created_at` 重排

## 小程序代码侧建议

### 课程类型定义

建议补充：

```ts
type Course = {
  course_id: string
  title: string
  description?: string
  cover_image?: string
  onshow?: boolean
  sort_number?: number | null
  created_at?: string
}
```

### 课程服务层

如果你们有类似 `getPublishedCoursesByUser(userId)` 的封装，统一在这一层改查询，不要在页面里散落排序逻辑。

### 页面层

页面层只负责展示接口返回顺序，不要再做：

```ts
courses.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
```

这类代码必须删掉。

## 不需要改的部分

### 1. 课程播放页

像 `/pages/courses/player?courseId=xxx` 这种按 `courseId` 打开课程详情/播放页的逻辑，不需要改。

### 2. 首页“王牌产品”卡片顺序

首页卡片顺序由 `home-config.photoWall.slides` 决定，不由 `courses.sort_number` 决定。

所以：
- 课程排序变化会影响“课程列表页顺序”
- 不会自动改变首页卡片的排列顺序

## 联调清单

### 后台联调

1. 在后台课程管理中拖拽两门课程交换位置
2. 刷新后台页面，确认顺序保持

### 小程序联调

1. 打开课程列表页
2. 确认顺序与后台一致
3. 关闭小程序再重新进入
4. 确认顺序仍一致

### 异常排查

如果小程序顺序仍不对，优先排查：

1. 是否仍在使用 `order=created_at.desc`
2. 是否页面层又做了一次本地排序
3. 是否课程列表用了旧缓存
4. 是否请求的不是本项目新版接口
