# 数据架构关系文档

## 1. 概述

本文档详细描述了系统的数据架构，包括所有数据表结构、字段定义、数据类型、约束条件及表间关系。系统采用PostgreSQL数据库，主要包含用户管理、课程管理、章节管理和授权管理等核心数据模型。

## 2. 数据表结构

### 2.1 用户表 (users)

| 字段名 | 数据类型 | 约束条件 | 默认值 | 描述 |
|-------|---------|---------|-------|------|
| user_id | uuid | NOT NULL, PRIMARY KEY | gen_random_uuid() | 用户唯一标识 |
| user_name | character varying | NOT NULL | - | 用户昵称 |
| user_code | character varying | NULL | - | 用户密码 |
| user_score | integer | NULL | 0 | 用户积分 |
| create_time | timestamp with time zone | NULL | timezone('utc'::text, now()) | 创建时间 |
| phone | text | NULL | - | 手机号 |
| avatar_url | text | NULL | - | 用户头像URL |

**索引**：
- `idx_users_user_name`：基于user_name字段的B树索引

### 2.2 专栏课表 (courses)

| 字段名 | 数据类型 | 约束条件 | 默认值 | 描述 |
|-------|---------|---------|-------|------|
| course_id | uuid | NOT NULL, PRIMARY KEY | extensions.uuid_generate_v4() | 专栏课唯一标识 |
| title | text | NOT NULL | - | 专栏课标题 |
| description | text | NULL | - | 专栏课描述 |
| cover_image | text | NULL | - | 专栏课封面图片 |
| created_at | timestamp with time zone | NULL | - | 创建时间 |
| owner_id | uuid | NULL | - | 专栏课所有者ID |

### 2.3 课程章节分类表 (chapters_category)

| 字段名 | 数据类型 | 约束条件 | 默认值 | 描述 |
|-------|---------|---------|-------|------|
| id | uuid | NOT NULL, PRIMARY KEY | gen_random_uuid() | 课程章节分类ID |
| chapters_category | text | NULL | - | 课程章节分类名称 |
| created_at | timestamp with time zone | NOT NULL | now() | 创建时间 |
| course_id | uuid | NULL | - | 专栏课ID，外键关联courses表 |
| chapters_sort | integer | NULL | 0 | 章节排序 |

**约束**：
- `chapters_category_course_id_fkey`：外键约束，关联courses表的course_id字段

### 2.4 课程视频表 (course_chapters)

| 字段名 | 数据类型 | 约束条件 | 默认值 | 描述 |
|-------|---------|---------|-------|------|
| id | uuid | NOT NULL, PRIMARY KEY | extensions.uuid_generate_v4() | 课程章节ID |
| title | text | NOT NULL | - | 视频标题 |
| description | text | NULL | - | 视频介绍 |
| cover_image_url | text | NULL | - | 封面图片URL |
| video_url | text | NULL | - | 视频URL |
| chapter_group | text | NULL | - | 章节名称 |
| chapter_number | real | NOT NULL | - | 视频排序 |
| created_at | timestamp with time zone | NOT NULL | now() | 创建时间 |
| updated_at | timestamp with time zone | NOT NULL | now() | 更新时间 |
| course_id | uuid | NULL | - | 专栏课ID，外键关联courses表 |
| category_id | uuid | NULL | - | 章节分类ID |

**约束**：
- `course_chapters_course_id_fkey`：外键约束，关联courses表的course_id字段，删除时级联删除

**触发器**：
- `update_course_chapters_updated_at`：更新前触发，自动更新updated_at字段

### 2.5 授权表 (course_authorizations)

| 字段名 | 数据类型 | 约束条件 | 默认值 | 描述 |
|-------|---------|---------|-------|------|
| id | uuid | NOT NULL, PRIMARY KEY | gen_random_uuid() | 授权记录唯一标识 |
| user_id | uuid | NOT NULL | - | 被授权用户ID，外键关联users表 |
| course_id | uuid | NOT NULL | - | 授权课程ID，外键关联courses表 |
| start_date | date | NULL | - | 授权开始日期 |
| end_date | date | NULL | - | 授权结束日期 |
| status | character varying(20) | NOT NULL | 'active'::character varying | 授权状态（active、expired、revoked） |
| created_at | timestamp with time zone | NOT NULL | timezone('utc'::text, now()) | 授权记录创建时间 |
| updated_at | timestamp with time zone | NOT NULL | timezone('utc'::text, now()) | 授权记录更新时间 |

**约束**：
- `course_authorizations_course_id_fkey`：外键约束，关联courses表的course_id字段，删除时级联删除
- `course_authorizations_user_id_fkey`：外键约束，关联users表的user_id字段，删除时级联删除

**索引**：
- `idx_course_authorizations_user_id`：基于user_id字段的B树索引
- `idx_course_authorizations_course_id`：基于course_id字段的B树索引
- `idx_course_authorizations_status`：基于status字段的B树索引
- `idx_course_authorizations_end_date`：基于end_date字段的B树索引

## 3. 表间关系

### 3.1 关系图

```
┌─────────────────┐     ┌─────────────────┐
│     users       │     │    courses      │
├─────────────────┤     ├─────────────────┤
│ user_id (PK)    │────▶│ owner_id (FK)   │
│ user_name       │     │ course_id (PK)  │
│ user_code       │     │ title           │
│ user_score      │     │ description     │
│ create_time     │     │ cover_image     │
│ phone           │     │ created_at      │
│ avatar_url      │     └─────────────────┘
└─────────────────┘             │
           │                    │
           ▼                    ▼
┌─────────────────────────────────────────────────┐
│              course_authorizations              │
├─────────────────────────────────────────────────┤
│ id (PK)                                         │
│ user_id (FK) ─────────────────────────────────┐ │
│ course_id (FK) ─────────────────────────────┐ │ │
│ start_date                                   │ │ │
│ end_date                                     │ │ │
│ status                                       │ │ │
│ created_at                                   │ │ │
│ updated_at                                   │ │ │
└─────────────────────────────────────────────┘ │ │
                                                 │ │
┌─────────────────┐                             │ │
│ chapters_category │                            │ │
├─────────────────┤                             │ │
│ id (PK)         │                             │ │
│ chapters_category│                             │ │
│ created_at      │                             │ │
│ course_id (FK) ──────────────────────────────┘ │
│ chapters_sort   │                               │
└─────────────────┘                               │
           │                                      │
           ▼                                      │
┌─────────────────┐                               │
│ course_chapters │                               │
├─────────────────┤                               │
│ id (PK)         │                               │
│ title           │                               │
│ description     │                               │
│ cover_image_url │                               │
│ video_url       │                               │
│ chapter_group   │                               │
│ chapter_number  │                               │
│ created_at      │                               │
│ updated_at      │                               │
│ course_id (FK) ─────────────────────────────────┘
│ category_id (FK)│
└─────────────────┘
```

### 3.2 关系说明

1. **用户与课程关系**：
   - 一个用户可以创建多个课程（一对多关系）
   - 通过`courses.owner_id`字段关联到`users.user_id`

2. **课程与章节分类关系**：
   - 一个课程可以有多个章节分类（一对多关系）
   - 通过`chapters_category.course_id`字段关联到`courses.course_id`

3. **章节分类与课程视频关系**：
   - 一个章节分类可以包含多个课程视频（一对多关系）
   - 通过`course_chapters.category_id`字段关联到`chapters_category.id`

4. **课程与课程视频关系**：
   - 一个课程可以包含多个课程视频（一对多关系）
   - 通过`course_chapters.course_id`字段关联到`courses.course_id`

5. **用户与授权关系**：
   - 一个用户可以拥有多个授权记录（一对多关系）
   - 通过`course_authorizations.user_id`字段关联到`users.user_id`

6. **课程与授权关系**：
   - 一个课程可以被授权给多个用户（一对多关系）
   - 通过`course_authorizations.course_id`字段关联到`courses.course_id`

## 4. 数据流向

### 4.1 课程创建流程

1. 用户登录系统
2. 创建课程，生成`course_id`
3. 为课程添加章节分类，生成`id`（章节分类ID）
4. 为每个章节分类添加课程视频，生成`id`（课程章节ID）
5. 课程视频关联到对应的课程和章节分类

### 4.2 用户授权流程

1. 管理员选择课程和用户
2. 创建授权记录，生成`id`（授权记录ID）
3. 授权记录关联到对应的课程和用户
4. 设置授权开始日期、结束日期和状态

### 4.3 数据访问流程

1. 用户请求访问课程
2. 系统检查用户是否已登录
3. 检查用户是否有该课程的授权
4. 如有授权，返回课程内容；否则，返回未授权错误

## 5. 数据完整性保障

1. **主键约束**：所有表都有唯一的主键，确保数据唯一性
2. **外键约束**：表间关系通过外键约束维护，确保数据一致性
3. **默认值**：关键字段设置合理默认值，确保数据完整性
4. **索引**：对常用查询字段创建索引，提高查询性能
5. **触发器**：自动维护更新时间等字段，确保数据准确性

## 6. 数据安全

1. **密码存储**：用户密码使用安全加密算法存储
2. **授权控制**：通过授权表控制用户对课程的访问权限
3. **数据隔离**：用户只能访问自己创建的课程和授权的课程
4. **审计日志**：记录关键操作，便于追溯

## 7. 数据备份与恢复

1. **定期备份**：建议定期对数据库进行全量备份
2. **增量备份**：对关键表进行增量备份，减少备份时间和空间
3. **恢复测试**：定期进行恢复测试，确保备份数据可用

## 8. 性能优化

1. **索引优化**：根据查询模式优化索引设计
2. **查询优化**：避免复杂查询，使用适当的连接方式
3. **分区表**：对大数据量表进行分区，提高查询性能
4. **缓存策略**：对热点数据进行缓存，减少数据库访问

## 9. 总结

本系统采用了清晰的数据架构设计，通过合理的数据表结构、约束条件和关系设计，确保了数据的完整性、一致性和安全性。系统支持用户管理、课程管理、章节管理和授权管理等核心功能，能够满足在线教育平台的基本需求。

## 10. 学习进度摘要

`course_learning_progress` 按 `user_id + course_id + video_id` 唯一保存小程序上报的播放摘要，`video_id` 关联 `course_chapters.id`。服务端通过原子 UPSERT 保留最高播放百分比，达到 95% 后标记为已完成；详细迁移脚本见 `docs/learning-progress.sql`。
