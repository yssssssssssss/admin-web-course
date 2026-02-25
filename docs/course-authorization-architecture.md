# 课程授权系统架构文档

## 1. 表结构关系

### 1.1 表关系图

```
┌─────────────┐      ┌────────────────────────┐      ┌─────────────┐
│   users     │      │ course_authorizations  │      │   courses   │
├─────────────┤      ├────────────────────────┤      ├─────────────┤
│ user_id     │──────│ user_id (FK)           │      │ course_id   │
│ user_name   │      │ course_id (FK)         │──────│ title       │
│ phone       │      │ start_date             │      │ description │
│ avatar_url  │      │ end_date               │      │ created_at  │
│ create_time │      │ status                 │      │ owner_id    │
└─────────────┘      │ created_at             │      └─────────────┘
                     │ updated_at             │
                     └────────────────────────┘
```

### 1.2 关系说明

- **用户表(users)** 与 **课程表(courses)** 是**多对多**关系
- **授权表(course_authorizations)** 作为中间表，实现用户与课程的关联
- 一个用户可以拥有多个课程的授权
- 一个课程可以被多个用户授权访问

## 2. 表字段详细介绍

### 2.1 用户表 (users)部分字段

| 字段名 | 类型 | 描述 |
|--------|------|------|
| `user_id` | `UUID` | 用户唯一标识，主键 |
| `user_name` | `VARCHAR` | 用户名 |
| `phone` | `VARCHAR` | 用户手机号（可选） |
| `avatar_url` | `VARCHAR` | 用户头像URL（可选） |
| `create_time` | `TIMESTAMP` | 用户创建时间 |

### 2.2 课程表 (courses)部分字段

| 字段名 | 类型 | 描述 |
|--------|------|------|
| `course_id` | `UUID` | 课程唯一标识，主键 |
| `title` | `VARCHAR` | 课程标题 |
| `description` | `TEXT` | 课程描述 |
| `created_at` | `TIMESTAMP` | 课程创建时间 |
| `owner_id` | `UUID` | 课程所有者ID，关联users表的user_id |

### 2.3 授权表 (course_authorizations)全部字段

| 字段名 | 类型 | 描述 |
|--------|------|------|
| `id` | `UUID` | 授权记录唯一标识，主键，默认使用`gen_random_uuid()`生成 |
| `user_id` | `UUID` | 被授权用户ID，外键关联users表的user_id，级联删除 |
| `course_id` | `UUID` | 授权课程ID，外键关联courses表的course_id，级联删除 |
| `start_date` | `DATE` | 授权开始日期，可为空 |
| `end_date` | `DATE` | 授权结束日期，可为空 |
| `status` | `VARCHAR(20)` | 授权状态，默认值为`active`，可选值：`active`、`expired`、`revoked` |
| `created_at` | `TIMESTAMP WITH TIME ZONE` | 授权记录创建时间，默认使用UTC时间 |
| `updated_at` | `TIMESTAMP WITH TIME ZONE` | 授权记录更新时间，默认使用UTC时间 |

## 3. 索引设计

授权表设计了以下索引以提高查询性能：

| 索引名 | 字段 | 类型 | 说明 |
|--------|------|------|------|
| `idx_course_authorizations_user_id` | `user_id` | B-tree | 加速按用户ID查询授权记录 |
| `idx_course_authorizations_course_id` | `course_id` | B-tree | 加速按课程ID查询授权记录 |
| `idx_course_authorizations_status` | `status` | B-tree | 加速按状态查询授权记录 |
| `idx_course_authorizations_end_date` | `end_date` | B-tree | 加速按结束日期查询授权记录，便于筛选即将过期的授权 |

## 4. 授权状态说明

### 4.1 状态定义

| 状态值 | 描述 | 访问权限 |
|--------|------|----------|
| `active` | 活跃状态 | 用户拥有该课程的完整访问权限 |
| `expired` | 过期状态 | 用户授权已过期，无法访问课程 |
| `revoked` | 已撤销状态 | 用户授权已被管理员撤销，无法访问课程 |

### 4.2 状态转换逻辑

1. **初始状态**：用户被添加到课程时，初始状态为`revoked`
2. **授权激活**：管理员为用户配置授权时间后，状态变为`active`
3. **自动过期**：当当前日期超过`end_date`时，状态自动变为`expired`
4. **手动撤销**：管理员可以随时将用户授权状态改为`revoked`

## 5. 授权逻辑流程

### 5.1 授权创建流程

1. 管理员选择课程和用户
2. 配置授权开始日期和结束日期
3. 系统创建授权记录，状态设为`active`
4. 用户获得该课程的访问权限

### 5.2 授权验证流程

1. 用户请求访问课程内容
2. 系统检查用户是否有该课程的授权记录
3. 检查授权记录状态是否为`active`
4. 检查当前日期是否在`start_date`和`end_date`之间
5. 验证通过则允许访问，否则拒绝访问

### 5.3 授权更新流程

1. 管理员修改用户的授权时间或状态
2. 系统更新授权记录
3. 用户的访问权限立即更新

## 6. API 接口说明

### 6.1 核心API路由

| 路由 | 方法 | 功能 |
|------|------|------|
| `/api/courses/[courseId]/users` | `GET` | 获取课程下的所有用户及授权信息 |
| `/api/courses/[courseId]/users` | `POST` | 添加用户到课程（初始状态为`revoked`） |
| `/api/courses/[courseId]/users/[userId]/authorizations` | `GET` | 获取用户在特定课程的授权信息 |
| `/api/courses/[courseId]/users/[userId]/authorizations` | `POST` | 创建或更新用户授权信息 |
| `/api/courses/[courseId]/users/[userId]/authorizations` | `DELETE` | 删除用户的课程授权 |

### 6.2 授权信息返回格式

```json
{
  "user_id": "uuid",
  "user_name": "用户名",
  "phone": "手机号",
  "avatar_url": "头像URL",
  "hasPermission": true,
  "authorizationInfo": {
    "status": "active",
    "start_date": "2023-01-01",
    "end_date": "2023-12-31"
  }
}
```

## 7. 前端实现逻辑

### 7.1 授权管理页面

1. **课程切换**：管理员可以切换不同课程，查看该课程下的所有用户
2. **用户搜索**：支持按用户名或手机号搜索用户
3. **授权配置**：点击用户卡片可配置授权时间范围
4. **批量操作**：支持批量授权或撤销授权

### 7.2 授权状态展示

- **活跃授权**：显示为绿色，展示授权时间范围
- **过期授权**：显示为红色，提示授权已过期
- **未授权**：显示为灰色，提示未授权

## 8. 最佳实践

### 8.1 授权管理建议

1. 定期检查授权过期情况，及时提醒用户或管理员
2. 对重要课程设置合理的授权期限，避免长期授权
3. 定期清理无效授权记录，保持数据库整洁
4. 为不同类型的用户设置不同的授权模板

### 8.2 性能优化建议

1. 使用索引加速授权查询
2. 批量处理授权操作，减少数据库请求次数
3. 缓存频繁访问的授权信息，减少数据库压力
4. 定期分析授权表的查询性能，优化索引设计

## 9. 安全考虑

1. 所有授权操作必须经过身份验证和权限检查
2. 授权记录的创建和修改必须记录审计日志
3. 敏感操作（如批量撤销授权）需要二次确认
4. 定期备份授权数据，防止数据丢失

## 10. 未来扩展方向

1. 支持更复杂的授权规则（如按章节授权、按功能模块授权）
2. 实现授权到期自动提醒功能
3. 支持授权模板管理，提高授权效率
4. 增加授权统计分析功能，提供数据可视化
5. 支持第三方系统集成，实现单点登录和授权同步
