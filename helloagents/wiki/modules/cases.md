# cases（案例管理）

## 目的
提供案例的增删改查、置顶、驳回等后台管理能力，并为首页模块提供可复用的数据来源。

## 模块概述
- **职责:** 案例管理 UI（/cases）与相关 API（/api/cases/*）
- **状态:** ✅稳定
- **最后更新:** 2026-01-27

## 规范

### 需求: 支持首页优秀学员检索已发布案例
**模块:** cases
提供只返回 `status=published` 且按 `user_id` 隔离的检索接口，避免将草稿/驳回案例暴露到首页配置选择。

#### 场景: 关键词检索
前置条件
- 已登录后台
- 预期结果1：`q` 匹配 `user_name` 或 `title`
- 预期结果2：最多返回 `limit` 条，按 `created_at` 倒序

## API接口
### [GET] /api/cases/search
**描述:** 检索当前账号的已发布案例。
**输入:** q, limit
**输出:** `{ data: CaseSearchItem[] }`

## 数据模型
### cases
| 字段 | 类型 | 说明 |
|------|------|------|
| user_id | string | 归属账号 |
| status | enum | draft / published / rejected |
| user_name | string | 学员名 |
| user_avatar | string | 头像 |
| title | string | 标题 |
| content | string | 正文 |
| content_html | string | 富文本正文（保留下划线样式用于跨端同步） |
| images | string[] | 图片 |

## 依赖
- auth-session（会话鉴权）

## 变更历史
- [202601272348_home_students_case_search](../../history/2026-01/202601272348_home_students_case_search/) - 新增 /api/cases/search（published-only）
