# 学习进度

## 目的
记录小程序学生的视频播放进度，并向课程所有者展示整体学习情况。

## 模块概述
- **职责:** 小程序上报、进度摘要持久化、课程概览和学生视频明细。
- **状态:** 🧪生产表已迁移，待端到端联调
- **最后更新:** 2026-07-13

## 规范

### 需求: 学生上报视频播放进度
**模块:** 小程序播放器与学习进度 API
小程序每 60 秒及暂停/结束/退出时上报 `courseId`、`videoId`、`currentTime`、`duration`。OOTD Express 后端从 App Session Bearer token 解析用户，检查有效授权后保存最高进度。

#### 场景: 达到完成阈值
播放百分比达到 95% 后标记视频已完成；未达到时展示具体百分比。该指标定义为播放进度，不等同于防跳播认证。

### 需求: 教师查看学习情况
**模块:** 教师后台
课程所有者可查看有效授权学生的课程平均进度、已开始人数、已完成视频数，并进入学生查看逐视频明细。

#### 场景: 无学习记录
授权学生即使没有进度记录，也显示为未开始，不从列表中隐藏。

## API接口

### POST `/api/learning-progress/report`
OOTD App Session Bearer token 上报播放位置；OOTD 服务端校验课程、视频和授权关系。

### GET `/api/courses/[courseId]/learning-progress`
课程所有者查询课程概览和分页学生摘要。

### GET `/api/courses/[courseId]/users/[userId]/learning-progress`
课程所有者查询学生逐视频进度。

## 数据模型

### course_learning_progress
按 `user_id + course_id + video_id` 唯一保存播放摘要，详情见 [数据模型](../data.md)。

## 依赖
- `users`、`courses`、`course_chapters`
- `course_authorizations`
- 小程序登录令牌和视频播放页
- 可选环境变量 `LEARNING_PROGRESS_SUPER_ADMIN_USER_IDS`

## 变更历史
- [202607122130_course-learning-progress](../../history/2026-07/202607122130_course-learning-progress/) - 新增课程学习进度能力
