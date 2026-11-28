# 数据模型

## 概述
数据存储在 Supabase（Postgres）。后台主要涉及用户、案例、首页配置（版本化）等表。

---

## 数据表/集合

### cases

**描述:** 学员案例内容（后台创建/编辑），用于首页「优秀学员」展示等。

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | uuid | 主键 | 案例ID |
| user_id | text/uuid | 非空 | 归属账号 |
| user_name | text | - | 学员/客户名称 |
| user_avatar | text | - | 学员头像 URL |
| title | text | 非空 | 标题 |
| content | text | 非空 | 正文 |
| content_html | text | - | 富文本正文（带样式，供小程序/前端渲染） |
| images | text[] | - | 图片 URL 列表 |
| status | enum | 非空 | draft / published / rejected |
| created_at | timestamptz | - | 创建时间 |
| updated_at | timestamptz | - | 更新时间 |

---

### home_configs / home_config_versions

**描述:** 首页配置与版本快照。配置以模块化 JSON 形式保存（hero/brands/students/photoWall 等）。

| 表 | 关键字段 | 说明 |
|----|----------|------|
| home_configs | user_id, current_version | 每个用户一行，指向当前版本 |
| home_config_versions | config_id, hero, brands, students... | 版本化快照（蛇形字段名） |

---

### users

**描述:** 后台账号信息。

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| user_id | uuid/text | 主键 | 用户ID |
| user_name | text | 唯一 | 用户名 |
| user_code | text | - | 密码/口令（当前为明文存储，需谨慎） |
| avatar_url | text | - | 头像 |

---

### course_learning_progress

**描述:** 每个学生、课程、视频一行的播放进度摘要，由小程序上报接口原子更新。

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | uuid | 主键 | 摘要记录 ID |
| user_id | uuid | 非空，外键 | 学生，关联 `users.user_id` |
| course_id | uuid | 非空，外键 | 课程，关联 `courses.course_id` |
| video_id | uuid | 非空，外键 | 视频，关联 `course_chapters.id` |
| max_progress_percent | numeric(5,2) | 0-100 | 最高播放百分比 |
| last_position_seconds | numeric(10,2) | >=0 | 最近一次播放位置 |
| completed | boolean | 非空 | 播放百分比达到 95% 后为 true |
| last_viewed_at | timestamptz | 可空 | 最近上报时间 |
| created_at / updated_at | timestamptz | 非空 | 创建/更新时间 |

**唯一约束:** `user_id + course_id + video_id`。

**索引:** `course_id,user_id`、`course_id,video_id`、`course_id,last_viewed_at`。

**注意:** 首版保存摘要，不保存逐次播放事件；上报由小程序节流，服务端通过 `upsert_course_learning_progress` 原子更新。
