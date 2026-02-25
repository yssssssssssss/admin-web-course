# 腾讯云点播视频上传转码工具

一个完整的 Python 工具，用于从本地上传视频到腾讯云点播，自动触发转码，并获取播放地址。

## ✨ 功能特性

- 🚀 **一键上传**：本地视频快速上传到腾讯云点播
- 🔄 **自动转码**：通过任务流自动触发转码处理
- ⏳ **智能等待**：自动轮询转码状态，无需手动干预
- 📹 **多格式支持**：支持 MP4、AVI、MOV 等常见视频格式
- 🖼️ **封面上传**：可选上传封面图片
- 📊 **进度显示**：实时显示文件大小和上传进度

## 📦 安装依赖

```bash
# 安装 Python 依赖
pip install -r requirements.txt
```

或者单独安装：

```bash
pip install qcloud-vod-python-sdk
```

## 🔑 配置步骤

### 1. 获取腾讯云 API 密钥

访问 [腾讯云控制台 - 访问管理](https://console.cloud.tencent.com/cam/capi)：

1. 创建或选择一个子用户/协作者
2. 创建密钥（获取 `SecretId` 和 `SecretKey`）
3. 确保用户有 VOD（云点播）相关权限

### 2. 创建转码任务流（可选）

如果你需要自动转码，建议先在腾讯云点播控制台创建任务流：

1. 登录 [腾讯云点播控制台](https://console.cloud.tencent.com/vod)
2. 左侧导航 → 【任务流管理】
3. 创建新任务流，配置转码模板、截图等
4. 记录任务流名称

## 🚀 使用方法

### 方法 1：修改脚本配置使用

```python
# 在 video_uploader.py 文件中修改以下配置：

SECRET_ID = "你的 SecretId"
SECRET_KEY = "你的 SecretKey"
PROCEDURE_NAME = "你的任务流名称"  # 可选

VIDEO_PATH = "./test_videos/sample.mp4"

# 运行脚本
python video_uploader.py
```

### 方法 2：命令行参数

```bash
python video_uploader.py <视频路径> <SecretId> <SecretKey> <任务流名称>

# 示例
python video_uploader.py ./my_video.mp4 AKIDxxxxx yyyyyyyyy MyProcedure
```

### 方法 3：编程调用

```python
from video_uploader import TencentVODUploader

# 创建上传器
uploader = TencentVODUploader(
    secret_id="你的 SecretId",
    secret_key="你的 SecretKey",
    region="ap-guangzhou"
)

# 执行上传转码
result = uploader.upload_and_transcode(
    video_path="./my_video.mp4",
    procedure_name="MyProcedure",  # 可选
    wait_for_transcode=True,
    transcode_timeout=300
)

# 查看结果
if result["success"]:
    print(f"✅ 转码成功！播放地址：{result.get('play_url')}")
else:
    print(f"❌ 失败：{result.get('error')}")
```

## 📝 参数说明

### TencentVODUploader 参数

| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| secret_id | str | ✅ | 腾讯云 API 密钥 ID |
| secret_key | str | ✅ | 腾讯云 API 密钥 Key |
| region | str | ❌ | 地域，默认为 ap-guangzhou |

### upload_and_transcode 参数

| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| video_path | str | ✅ | 本地视频文件路径 |
| procedure_name | str | ❌ | 任务流名称（用于转码） |
| cover_path | str | ❌ | 封面图片路径 |
| wait_for_transcode | bool | ❌ | 是否等待转码完成 |
| transcode_timeout | int | ❌ | 转码等待超时时间（秒） |

## 📊 返回结果

### 成功示例

```json
{
  "success": true,
  "file_id": "528xxx7456217xxx5",
  "media_url": "https://xxx.vod2.myqcloud.com/xxx.mp4",
  "cover_url": "https://xxx.vod2.myqcloud.com/xxx.jpg",
  "play_url": "https://xxx.vod2.myqcloud.com/xxx.m3u8",
  "duration": 120.5,
  "status": "Success",
  "request_id": "xxx-xxx-xxx"
}
```

### 失败示例

```json
{
  "success": false,
  "error": "上传失败: 权限不足",
  "status": "Failed",
  "file_id": null
}
```

## 🎯 完整示例流程

```python
#!/usr/bin/env python3
from video_uploader import TencentVODUploader

def main():
    # 配置
    SECRET_ID = "你的 SecretId"
    SECRET_KEY = "你的 SecretKey"
    PROCEDURE_NAME = "你的任务流名称"

    # 要上传的视频
    video_path = "./sample.mp4"

    # 创建上传器
    uploader = TencentVODUploader(SECRET_ID, SECRET_KEY)

    try:
        # 执行完整流程
        print("开始上传和转码...")
        result = uploader.upload_and_transcode(
            video_path=video_path,
            procedure_name=PROCEDURE_NAME,
            wait_for_transcode=True,
            transcode_timeout=300
        )

        # 处理结果
        if result["success"]:
            print("\n" + "="*60)
            print("✅ 上传转码成功！")
            print("="*60)
            print(f"FileId: {result['file_id']}")
            print(f"播放地址: {result.get('play_url')}")
            print(f"视频时长: {result.get('duration')} 秒")

            # 保存到文件
            with open("upload_result.json", "w", encoding="utf-8") as f:
                import json
                json.dump(result, f, indent=2, ensure_ascii=False)
            print("\n结果已保存到 upload_result.json")
        else:
            print(f"\n❌ 失败: {result.get('error')}")

    except Exception as e:
        print(f"\n❌ 程序异常: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    main()
```

## ⚙️ 高级用法

### 1. 批量上传多个视频

```python
import os
from video_uploader import TencentVODUploader

uploader = TencentVODUploader("SecretId", "SecretKey")
video_dir = "./videos"

for filename in os.listdir(video_dir):
    if filename.endswith((".mp4", ".avi", ".mov")):
        video_path = os.path.join(video_dir, filename)
        print(f"正在处理: {filename}")

        result = uploader.upload_and_transcode(
            video_path=video_path,
            procedure_name="MyProcedure",
            wait_for_transcode=False  # 批量上传时不等待
        )

        if result["success"]:
            print(f"✅ {filename} 上传成功，FileId: {result['file_id']}")
        else:
            print(f"❌ {filename} 上传失败")
```

### 2. 单独使用上传功能（不同步等待）

```python
from video_uploader import TencentVODUploader

uploader = TencentVODUploader("SecretId", "SecretKey")

# 只上传，不等待转码
upload_result = uploader.upload_video(
    video_path="./my_video.mp4",
    procedure_name="MyProcedure"
)

if upload_result["success"]:
    print(f"上传成功，FileId: {upload_result['file_id']}")
    print("可稍后调用 wait_for_transcode 获取转码结果")
```

## 🔍 故障排查

### 常见错误

**1. 未安装 SDK**
```
❌ 错误：未安装 qcloud-vod-python-sdk
```
解决：`pip install qcloud-vod-python-sdk`

**2. 密钥错误**
```
上传失败: AuthFailure.SignatureFailure
```
解决：检查 SecretId 和 SecretKey 是否正确

**3. 权限不足**
```
上传失败: UnauthorizedOperation
```
解决：在腾讯云控制台为子用户添加 VOD 权限

**4. 文件不存在**
```
FileNotFoundError: 视频文件不存在: ./xxx.mp4
```
解决：检查文件路径是否正确

**5. 转码超时**
```
⏰ 等待转码超时
```
解决：增加 transcode_timeout 参数值

### 调试技巧

```python
# 启用详细日志
import logging
logging.basicConfig(level=logging.DEBUG)
```

## 📚 参考文档

- [腾讯云点播 Python SDK 文档](https://cloud.tencent.com/document/product/266/32319)
- [腾讯云点播控制台](https://console.cloud.tencent.com/vod)
- [API 密钥管理](https://console.cloud.tencent.com/cam/capi)
- [任务流管理](https://console.cloud.tencent.com/vod/workflow)

## 📄 许可证

本工具基于 MIT 许可证开源。

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📞 支持

如有问题，请提交 GitHub Issue 或联系开发者。
