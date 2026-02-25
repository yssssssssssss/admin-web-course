# home-config（官网参数配置）

## 目的
为「官网/小程序首页」提供可视化配置与实时预览，并将配置版本化保存到 Supabase。

## 模块概述
- **职责:** 编辑首页模块配置（hero/brands/students/photoWall/...）并预览
- **状态:** 🚧开发中
- **最后更新:** 2026-01-27

## 规范

### 需求: 首页优秀学员关联案例检索
**模块:** home-config
在「优秀学员」模块增加搜索框，从当前账号的 `cases` 表中检索 `status=published` 的案例；选择后自动把头像、用户名、标题、内容与图片展示在学员卡片中。

#### 场景: 搜索与选择
前置条件
- 已登录后台
- `cases` 表存在当前账号的已发布案例
- 预期结果1：输入关键词可返回匹配案例列表（学员名/标题）
- 预期结果2：点击某案例后自动新增一条学员卡片并填充字段

## API接口
### [GET] /api/cases/search
**描述:** 检索当前账号已发布案例。
**输入:** q, limit
**输出:** CaseSearchItem 列表

## 数据模型
### HomeConfig.students.items
| 字段 | 类型 | 说明 |
|------|------|------|
| avatar | string | 头像 URL |
| name | string | 学员名 |
| title | string | 案例标题（可选） |
| remark | string | 内容（沿用字段名） |
| images | string[] | 图片列表（可选） |
| caseId | string | 关联案例 ID（可选） |

## 依赖
- cases 模块（检索 published 案例）
- auth-session 模块（会话鉴权）

## 变更历史
- [202601272348_home_students_case_search](../../history/2026-01/202601272348_home_students_case_search/) - 优秀学员模块新增案例检索与卡片填充

