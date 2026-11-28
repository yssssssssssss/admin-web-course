# 小程序学习进度接入

本项目只提供服务端 API，播放器需要在微信小程序中接入以下逻辑。

## 上报时机

- 播放中每 60 秒上报一次。
- `pause`、`ended`、切换视频和页面退出时立即补报。
- 不要把 `<video>` 的 `timeupdate` 事件逐次发送到网络。
- 断网时保留每个视频最后一条待发送记录，恢复网络后重试；服务端按唯一键幂等更新。

## 请求

```js
wx.request({
  url: `${API_BASE}/api/learning-progress/report`,
  method: 'POST',
  header: { Authorization: `Bearer ${accessToken}` },
  data: {
    courseId,
    videoId, // course_chapters.id
    currentTime: Number(videoContext.currentTime),
    duration: Number(videoContext.duration),
  },
});
```

OOTD Express 后端从现有 App Session Bearer token 解析学生 `user_id`，不会信任请求体中的用户身份。视频必须属于课程，学生必须有有效课程授权；播放百分比达到 95% 后返回 `completed: true`。

## 联调前提

1. 小程序通过现有 `UserService.ensureSessionToken()` 取得 OOTD App Session token。
2. 微信后台将 OOTD API 域名加入 request 合法域名。
3. 先在测试 Supabase 执行 `docs/learning-progress.sql`，再用真实课程/学生授权数据联调。
