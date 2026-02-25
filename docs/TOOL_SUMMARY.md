# 腾讯云点播 Python 工具包 - 完整解决方案

## 📦 项目概览

本工具包提供了从本地上传视频到腾讯云点播、触发转码、获取播放地址的完整解决方案。

---

## 🗂️ 文件结构

```
admin-web/
├── video_uploader.py                 # 完整功能类库 (11KB)
├── simple_upload_example.py          # 简化示例脚本 (4.5KB)
├── test_upload.py                    # 环境测试脚本 (2.5KB)
├── requirements.txt                  # Python 依赖 (109B)
├── quick_start.sh                    # 一键启动脚本 (680B)
├── README_VIDEO_UPLOADER.md          # 详细使用文档 (7.5KB)
└── TOOL_SUMMARY.md                   # 本文件
```

---

## 🎯 快速开始

### 方式 1：使用简化示例（推荐新手）

```bash
# 1. 安装依赖
pip install qcloud-vod-python-sdk

# 2. 编辑 simple_upload_example.py，配置密钥
SECRET_ID = "你的 SecretId"
SECRET_KEY = "你的 SecretKey"
PROCEDURE_NAME = "你的任务流名称"  # 可选

# 3. 上传视频
python simple_upload_example.py ./your_video.mp4
```

### 方式 2：使用完整功能类（推荐生产环境）

```python
from video_uploader import TencentVODUploader

uploader = TencentVODUploader("SecretId", "SecretKey")

result = uploader.upload_and_transcode(
    video_path="./video.mp4",
    procedure_name="MyProcedure",  # 可选
    wait_for_transcode=True,
    transcode_timeout=300
)

if result["success"]:
    print(f"播放地址: {result['play_url']}")
```

---

## ✨ 核心功能对比

| 功能 | simple_upload_example.py | video_uploader.py |
|------|--------------------------|-------------------|
| 上传视频 | ✅ | ✅ |
| 自动转码 | ✅ (通过任务流) | ✅ (通过任务流) |
| 轮询转码状态 | ❌ | ✅ |
| 获取最终播放地址 | ⚠️ 仅基础信息 | ✅ 完整信息 |
| 批量上传 | ❌ | ✅ |
| 错误处理 | 基础 | 完整 |
| 类型提示 | ❌ | ✅ |
| 文档说明 | ✅ | ✅ |

---

## 📚 详细使用指南

### 1. 获取腾讯云 API 密钥

**步骤：**
1. 访问 [腾讯云控制台 - 访问管理](https://console.cloud.tencent.com/cam/capi)
2. 点击「新建密钥」创建子用户
3. 记录 `SecretId` 和 `SecretKey`
4. 确保子用户有 VOD 相关权限

**权限示例：**
```
QcloudVODFullAccess        # 云点播全权限
QcloudVODUploadAccess      # 上传权限
```

### 2. 创建转码任务流（可选但推荐）

**步骤：**
1. 登录 [腾讯云点播控制台](https://console.cloud.tencent.com/vod)
2. 左侧导航 → 任务流管理 → 创建任务流
3. 配置转码模板（多清晰度、码率等）
4. 配置截图（封面、时间轴截图）
5. 保存任务流，记录名称

**任务流作用：**
- 自动触发转码
- 生成多种清晰度
- 自动生成封面
- 转码完成后发送回调

### 3. 环境测试

```bash
# 运行测试脚本验证环境
python test_upload.py
```

### 4. 上传测试

```bash
# 上传一个测试视频
python simple_upload_example.py ./test_video.mp4
```

---

## 🔍 高级用法

### 批量上传

```python
import os
from video_uploader import TencentVODUploader

uploader = TencentVODUploader("SecretId", "SecretKey")

video_dir = "./videos"
for filename in os.listdir(video_dir):
    if filename.endswith((".mp4", ".avi")):
        result = uploader.upload_and_transcode(
            video_path=os.path.join(video_dir, filename),
            wait_for_transcode=False  # 批量时不等待
        )
        print(f"{filename}: {result['file_id']}")
```

### 自定义转码参数

```python
# 上传时指定更多参数
result = uploader.upload_video(
    video_path="./video.mp4",
    procedure_name="MyProcedure",
    cover_path="./cover.jpg",      # 封面上传
    storage_region="ap-guangzhou"  # 指定存储地域
)
```

### 异步转码监控

```python
# 上传后不等待，手动轮询
upload_result = uploader.upload_video(
    video_path="./video.mp4",
    procedure_name="MyProcedure"
)

file_id = upload_result["file_id"]

# 后台轮询转码状态
transcode_result = uploader.wait_for_transcode(
    file_id=file_id,
    timeout=600,
    interval=10
)
```

---

## 📊 返回结果格式

### 上传成功

```json
{
  "success": true,
  "file_id": "528xxx7456217xxx5",
  "media_url": "https://xxx.vod2.myqcloud.com/xxx.mp4",
  "cover_url": "https://xxx.vod2.myqcloud.com/xxx.jpg",
  "request_id": "xxx-xxx-xxx"
}
```

### 完整转码结果

```json
{
  "success": true,
  "file_id": "528xxx7456217xxx5",
  "play_url": "https://xxx.vod2.myqcloud.com/xxx.m3u8",
  "duration": 120.5,
  "status": "Success",
  "media_url": "https://xxx.vod2.myqcloud.com/xxx.mp4",
  "cover_url": "https://xxx.vod2.myqcloud.com/xxx.jpg"
}
```

### 失败结果

```json
{
  "success": false,
  "error": "AuthFailure.SignatureFailure",
  "status": "Failed"
}
```

---

## ⚠️ 常见问题

### Q1: ImportError: No module named 'qcloud_vod'
**A:** 安装 SDK
```bash
pip install qcloud-vod-python-sdk
```

### Q2: AuthFailure.SignatureFailure
**A:** 检查 SecretId 和 SecretKey 是否正确

### Q3: UnauthorizedOperation
**A:** 为子用户添加 VOD 权限

### Q4: 转码超时
**A:** 增加 transcode_timeout 参数
```python
result = uploader.upload_and_transcode(
    video_path="./video.mp4",
    transcode_timeout=600  # 增加到10分钟
)
```

### Q5: 如何获取任务流名称？
**A:** 
1. 登录 https://console.cloud.tencent.com/vod/workflow
2. 查看已创建的任务流列表
3. 复制任务流名称

---

## 🔗 相关链接

- [腾讯云点播 Python SDK 文档](https://cloud.tencent.com/document/product/266/32319)
- [腾讯云点播控制台](https://console.cloud.tencent.com/vod)
- [API 密钥管理](https://console.cloud.tencent.com/cam/capi)
- [任务流管理](https://console.cloud.tencent.com/vod/workflow)
- [转码模板](https://console.cloud.tencent.com/vod/transcode)

---

## 📝 更新日志

### v1.0.0 (2024-11-18)
- ✅ 初始版本发布
- ✅ 支持视频上传和转码
- ✅ 完整的错误处理
- ✅ 详细的使用文档

---

## 🤝 技术支持

如有问题，请：
1. 查看 README_VIDEO_UPLOADER.md 详细文档
2. 运行 test_upload.py 检查环境
3. 提交 GitHub Issue

---

## 📄 许可证

MIT License

---

**🎉 开始使用吧！**
