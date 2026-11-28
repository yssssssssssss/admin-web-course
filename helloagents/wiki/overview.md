# admin-web（课程后台）

> 本文件包含项目级别的核心信息。详细的模块文档见 `modules/` 目录。

---

## 1. 项目概述

### 目标与背景
为课程/内容/官网配置提供后台管理能力（登录、案例管理、官网参数配置、内容管理等），并与 Supabase 数据表进行读写。

### 范围
- **范围内:** 登录与会话、案例管理、官网参数配置（含预览）、后台内容管理能力
- **范围外:** 生产部署编排、Supabase 表结构迁移与 RLS 策略设计

### 干系人
- **负责人:** 项目维护者/管理员

---

## 2. 模块索引

| 模块名称 | 职责 | 状态 | 文档 |
|---------|------|------|------|
| auth-session | 登录与会话（Cookie/JWT） | ✅稳定 | [modules/auth-session.md](modules/auth-session.md) |
| cases | 案例管理与 API | ✅稳定 | [modules/cases.md](modules/cases.md) |
| home-config | 官网参数配置与预览 | 🚧开发中 | [modules/home-config.md](modules/home-config.md) |
| learning-progress | 学生课程播放进度与教师统计 | 🧪待联调 | [modules/learning-progress.md](modules/learning-progress.md) |

---

## 3. 快速链接
- [技术约定](../project.md)
- [架构设计](arch.md)
- [API 手册](api.md)
- [数据模型](data.md)
- [变更历史](../history/index.md)
