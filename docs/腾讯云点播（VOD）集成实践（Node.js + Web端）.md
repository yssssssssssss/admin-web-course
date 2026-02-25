# 腾讯云点播（VOD）集成实践（Node.js + Web端）

## —— 视频上传、自动转码、状态通知、链接生成与播放器搭建

------

## 🧩 一、整体业务流程概述

本方案适用于基于 **Node.js 后端 + Web 前端** 构建的应用，集成 **腾讯云点播（VOD）** 服务，实现如下功能：

1. **视频上传**：通过腾讯云点播 API 上传视频到点播存储（支持高可用、高扩展）；
2. **自动转码**：上传后自动触发多清晰度转码（如 360p / 720p / 1080p），生成 HLS 流；
3. **转码状态监听**：通过 **回调通知 或 轮询** 的方式获知转码完成；
4. **生成访问链接**：获取转码后的 **视频播放地址（如 .m3u8）** 与 **封面图 URL**；
5. **前端播放器搭建**：在 Web 端使用 **HTML5 Video 或 Video.js 等播放器**，播放点播视频；
6. **（可选）封面图管理**：上传或自动生成封面，与视频关联并展示。

------

## 🧰 二、技术栈

| 组件           | 说明                                    |
| :------------- | :-------------------------------------- |
| **前端**       | Web 页面（HTML + JS 或 Vue/React）      |
| **后端**       | Node.js（Express/Koa/Fastify 等框架）   |
| **视频服务**   | 腾讯云点播（VOD）                       |
| **存储与加速** | 腾讯云对象存储（COS） + CDN（自动接入） |
| **转码**       | 点播自动转码为多清晰度 HLS              |
| **通知机制**   | 腾讯云点播回调 / 轮询任务状态           |

------

## 📤 三、1. 视频上传（Node.js + 腾讯云点播 API）

### 1.1 安装腾讯云点播官方 SDK

```
npm install @tencentcloud/vod-nodejs-sdk
```

### 1.2 初始化 VOD 客户端

```
// vodClient.js
const Vod = require('@tencentcloud/vod-nodejs-sdk');

const clientConfig = {
  credential: {
    secretId: '你的SecretId',     // 替换为实际值
    secretKey: '你的SecretKey',   // 替换为实际值
  },
  region: 'ap-guangzhou',         // 根据你的点播资源地域填写
  profile: {
    httpProfile: {
      endpoint: 'vod.tencentcloudapi.com',
    },
  },
};

const vodClient = new Vod.Client(clientConfig);

module.exports = vodClient;
```

### 1.3 调用上传接口：CreateUploadVideo

```
// uploadVideo.js
const vodClient = require('./vodClient');

async function uploadVideo(title, fileName) {
  const params = {
    MediaFilePath: '', // 一般由客户端直传，服务端可为空
    MediaType: 'mp4',  // 根据实际视频格式填写
    MediaName: title,
    Title: title,
    Description: '上传的视频描述',
  };

  try {
    const command = new Vod.CreateUploadVideoCommand(params);
    const response = await vodClient.send(command);
    console.log('上传任务已创建：', response);
    // 返回 UploadAddress, UploadAuth, VideoId 等信息
    return response;
  } catch (error) {
    console.error('视频上传失败：', error);
  }
}

module.exports = { uploadVideo };
```

> 📌 **说明**：
>
> - 通常生产环境中，**视频文件由前端通过点播上传 SDK 直传到点播存储**，后端只负责创建上传任务，返回签名和地址；
> - 你也可以使用 **服务端直传（较少用，适合小文件）**，但推荐使用 **客户端直传 + 后端签发 UploadAuth 和 UploadAddress**。

------

## 🔄 四、2. 自动转码（点播服务自动完成）

### ✅ 腾讯云点播特性：

- 你**无需手动调用转码 API**；
- 只需在 **点播控制台** 或 **通过 API 设置转码模板**，上传后点播会**自动触发转码任务**，生成多清晰度的 HLS（.m3u8）流；
- 常用清晰度如：**480p，720p，1080p**，支持自适应码率。

### 如何设置转码模板？

- 通过 **腾讯云点播控制台：「模板管理」→「转码模板」** 提前创建；
- 或通过 API 创建转码模板组，并在上传时指定使用。

> 🎯 推荐：提前在控制台配置好多套清晰度模板，上传后自动匹配。

------

## 📡 五、3. 转码完成通知（自动提醒）

### 方式 1（推荐）：**使用腾讯云点播回调通知（服务端监听）**

- 

  你可以在腾讯云点播控制台配置 **“任务流回调” 或 “转码完成回调”** 地址，比如：

  ```
  https://your-domain.com/api/vod/callback
  ```

- 点播服务在**转码完成后，会主动向该回调地址发送 HTTP 请求**，包含任务 ID、视频 ID、状态等信息；

- 你需要在你的 Node.js 服务中实现一个 **HTTP 接口来接收该回调**，并更新数据库状态，比如标记某视频“转码完成”。

🔧 示例回调数据（简化）：

```
{
  "EventType": "TranscodeComplete",
  "FileId": "your-file-id",
  "Definition": 10,  // 清晰度模板ID
  "Status": "Success"
}
```

> 📌 你需要：
>
> - 搭建一个 HTTPS 接口用于接收回调；
> - 解析回调参数，根据 FileId / VideoId 查询数据库，更新状态；
> - 可触发后续逻辑：如通知前端、生成播放链接等。

------

### 方式 2（备选）：轮询任务状态（Polling）

如果不想用回调，你也可以：

- 通过 **VideoId** 定时调用 **DescribeTaskDetail 或 DescribeMediaInfos API**，轮询转码状态；
- 但这种方式实时性较差，消耗更多 API 调用，**不推荐用于生产环境高并发场景**。

------

## 🔗 六、4. 生成可访问的视频链接（播放地址）

### 转码完成后，点播会为每个清晰度生成一个 **HLS 流地址（.m3u8）**

你可以通过以下方式获取播放地址：

### 方法 1：通过 **SearchMedia 或 DescribeMediaInfos** API，查询视频信息，获取播放地址：

```
// getVideoPlayInfo.js
const vodClient = require('./vodClient');

async function getVideoPlayUrls(videoId) {
  try {
    const command = new Vod.DescribeMediaInfosCommand({
      FileIds: [videoId],
    });
    const response = await vodClient.send(command);
    console.log('视频信息：', response);
    // 从返回中解析 HLS 地址（.m3u8）和封面图
    return response;
  } catch (error) {
    console.error('获取视频播放信息失败：', error);
  }
}

module.exports = { getVideoPlayUrls };
```

🔒 **注意**：

- 默认情况下，视频是**私有读权限**，返回的地址可能是内部地址或需要签名；
- 你可以通过 **控制台设置视频为公有读**（不推荐），或**生成临时播放签名 URL（推荐）**；

------

### 方法 2（推荐）：**生成临时播放签名 URL（后端生成，前端使用）**

- 通过 **GetPlayInfo API** 获取可播放的 HLS 地址；
- 然后为该地址**生成临时签名 URL（带过期时间）**，提升安全性；
- 最后将这个临时 URL 返回给 **前端 Web 播放器** 进行播放。

> 📌 你可使用 SDK 中的 `GetPlayInfo`+ 签名逻辑，或直接使用控制台配置 CDN 加速与公开访问（根据业务需求）。

------

## 🎮 七、5. 搭建 Web 端播放器（用户预览）

### 推荐播放器方案：

| 方案                                                      | 说明                                        | 是否推荐             |
| :-------------------------------------------------------- | :------------------------------------------ | :------------------- |
| **方案 1（推荐）：HTML5 `<video>`标签**                   | 原生支持 HLS（需浏览器兼容，或引入 hls.js） | ✅ 推荐，简单、高性能 |
| **方案 2：Video.js + hls.js**                             | 更强大、可定制 UI、支持 HLS、多格式         | ✅ 推荐，适合复杂场景 |
| **方案 3：第三方播放器组件（如 plyr、vue-video-player）** | UI 美观，封装良好，适合快速开发             | ✅ 可选               |

------

### 📄 示例：使用 HTML5 + hls.js 播放 .m3u8 视频（Web 前端）

1. 引入 hls.js：

```
<script src="https://cdn.jsdelivr.net/npm/hls.js@latest"></script>
<video id="video" controls></video>
```

1. JavaScript 逻辑：

```
const video = document.getElementById('video');
const videoSrc = 'https://your-cdn-or-vod-domain/xxx/xxx.m3u8'; // 替换为实际 HLS 地址

if (Hls.isSupported()) {
  const hls = new Hls();
  hls.loadSource(videoSrc);
  hls.attachMedia(video);
  hls.on(Hls.Events.MANIFEST_PARSED, () => {
    video.play();
  });
} else if (video.canPlayType('application/vnd.apple.mpegurl')) {
  // Safari 原生支持 HLS
  video.src = videoSrc;
  video.play();
} else {
  console.error('当前浏览器不支持 HLS 播放');
}
```

> ✅ 如果你使用 **CDN 加速点播地址**，加载速度更快，适合全球用户。

------

## 🖼 八、6. 封面图管理（可选）

### 方式 1：点播自动生成首帧封面（推荐）

- 你可以在 **转码模板中启用“封面自动截取”**，点播会为每个视频自动生成首帧图；
- 通过 API 获取该封面地址，或直接使用点播返回的默认封面 URL；

### 方式 2：手动上传封面图

- 上传一张设计好的封面（如 PNG/JPG）到 **COS 或你自己的图床**；
- 获取该图片的 HTTPS 访问地址；
- 通过 **UpdateVideoInfo 接口**，将该 URL 设置为该视频的封面：

```
{
  "VideoId": "your-video-id",
  "CoverURL": "https://your-cos-domain/cover.jpg"
}
```

------

## 📚 九、官方文档参考

| 功能                               | 文档链接                                                   |
| :--------------------------------- | :--------------------------------------------------------- |
| 腾讯云点播 Node.js SDK             | https://www.npmjs.com/package/@tencentcloud/vod-nodejs-sdk |
| 创建上传任务（CreateUploadVideo）  | https://cloud.tencent.com/document/product/266/9759        |
| 获取视频信息（DescribeMediaInfos） | https://cloud.tencent.com/document/product/266/2838        |
| 获取播放信息 & 临时 URL            | https://cloud.tencent.com/document/product/266/33419       |
| 转码模板管理                       | https://cloud.tencent.com/document/product/266/9760        |
| 回调通知配置                       | https://cloud.tencent.com/document/product/266/7829        |
| HLS 播放与兼容性                   | https://cloud.tencent.com/document/product/266/9760        |

------

## ✅ 十、总结流程图（简化版）

```
[前端] ---上传视频---> [Node.js 后端：CreateUploadVideo] 
                        ↓
              [点播服务：接收文件，自动转码]
                        ↓
              [转码完成回调 / 轮询状态]
                        ↓
              [后端：GetMediaInfo / GetPlayInfo]
                        ↓
              [生成 HLS 播放地址 + 封面 URL]
                        ↓
              [前端：HTML5 / Video.js 播放器展示]
```