#!/usr/bin/env python3
"""
简化版示例：腾讯云点播上传转码
快速上手版本
"""

import os
import sys

# ========== 配置区域 - 建议使用环境变量 ==========
SECRET_ID = os.getenv("TENCENT_SECRET_ID") or ""
SECRET_KEY = os.getenv("TENCENT_SECRET_KEY") or ""
REGION = os.getenv("TENCENT_REGION") or "ap-guangzhou"
PROCEDURE_NAME = os.getenv("TENCENT_PROCEDURE_NAME") or ""  # 可选：任务流名称
# ==================================================

def main():
    # 检查命令行参数
    if len(sys.argv) < 2:
        print("用法: python simple_upload_example.py <视频文件路径>")
        print("示例: python simple_upload_example.py ./my_video.mp4")
        return

    video_path = sys.argv[1]

    # 检查文件是否存在
    if not os.path.exists(video_path):
        print(f"❌ 错误：文件 {video_path} 不存在")
        return

    if not SECRET_ID or not SECRET_KEY:
        print("❌ 错误：缺少腾讯云密钥环境变量")
        print("请设置：TENCENT_SECRET_ID / TENCENT_SECRET_KEY")
        return

    try:
        from qcloud_vod.vod_upload_client import VodUploadClient
        from qcloud_vod.model import VodUploadRequest

        print("=" * 60)
        print("🚀 腾讯云点播上传转码示例")
        print("=" * 60)
        print(f"📹 视频文件: {video_path}")
        print(f"📏 文件大小: {os.path.getsize(video_path) / 1024 / 1024:.2f} MB")
        print(f"🌏 地域: {REGION}")
        print()

        # 步骤 1: 初始化客户端
        print("1️⃣ 初始化上传客户端...")
        client = VodUploadClient(SECRET_ID, SECRET_KEY)
        print("   ✅ 客户端初始化成功")

        # 步骤 2: 构造请求
        print("\n2️⃣ 构造上传请求...")
        request = VodUploadRequest()
        request.MediaFilePath = video_path

        if PROCEDURE_NAME:
            request.Procedure = PROCEDURE_NAME
            print(f"   ✅ 任务流: {PROCEDURE_NAME}")
        else:
            print("   ℹ️ 未配置任务流，将跳过转码")

        # 步骤 3: 执行上传
        print("\n3️⃣ 开始上传...")
        try:
            response = client.upload(REGION, request)
            print("\n✅ 上传成功!")
            print(f"   FileId: {response.FileId}")
            print(f"   媒体地址: {response.MediaUrl}")

            if hasattr(response, 'CoverUrl') and response.CoverUrl:
                print(f"   封面地址: {response.CoverUrl}")

            # 保存结果
            with open("upload_result.json", "w", encoding="utf-8") as f:
                import json
                result = {
                    "success": True,
                    "file_id": response.FileId,
                    "media_url": response.MediaUrl,
                    "cover_url": response.CoverUrl if hasattr(response, 'CoverUrl') else None,
                    "request_id": response.RequestId
                }
                json.dump(result, f, indent=2, ensure_ascii=False)
            print("\n💾 结果已保存到 upload_result.json")

        except Exception as e:
            print(f"\n❌ 上传失败: {e}")
            return

        # 步骤 4: 如果配置了任务流，等待转码
        if PROCEDURE_NAME:
            print(f"\n⏳ 等待转码完成 (FileId: {response.FileId})...")
            print("注意：转码通常需要 1-5 分钟，请耐心等待...")

            # 这里可以添加轮询逻辑，但为了简化示例，我们只显示基本信息
            print("\n💡 提示：")
            print("   - 你可以在控制台查看转码进度：")
            print("     https://console.cloud.tencent.com/vod/media")
            print("   - 转码完成后，MediaUrl 可能会更新为转码后的地址")
            print("   - 建议使用任务流返回的 FileId 调用 DescribeMediaInfos 获取详细信息")

        print("\n" + "=" * 60)
        print("🎉 流程完成!")
        print("=" * 60)

    except ImportError:
        print("❌ 错误：未安装 qcloud-vod-python-sdk")
        print("\n请运行以下命令安装：")
        print("pip install qcloud-vod-python-sdk")
        return
    except Exception as e:
        print(f"\n❌ 程序异常: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    main()
