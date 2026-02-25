#!/usr/bin/env python3
"""
简化版示例：腾讯云点播上传转码 (使用通用 SDK)
快速上手版本
"""

import os
import sys
import json
from datetime import datetime

# ========== 配置区域 - 建议使用环境变量 ==========
SECRET_ID = os.getenv("TENCENT_SECRET_ID") or ""
SECRET_KEY = os.getenv("TENCENT_SECRET_KEY") or ""
PROCEDURE_NAME = os.getenv("TENCENT_PROCEDURE_NAME") or ""  # 可选：任务流名称
REGION = os.getenv("TENCENT_REGION") or "ap-guangzhou"
# ==================================================


def main():
    # 检查命令行参数
    if len(sys.argv) < 2:
        print("用法: python simple_upload_example_v2.py <视频文件路径>")
        print("示例: python simple_upload_example_v2.py ./my_video.mp4")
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

    print("=" * 60)
    print("🚀 腾讯云点播上传转码示例 (通用 SDK 版)")
    print("=" * 60)
    print(f"📹 视频文件: {video_path}")
    print(f"📏 文件大小: {os.path.getsize(video_path) / 1024 / 1024:.2f} MB")
    print()

    try:
        from tencentcloud.common import credential
        from tencentcloud.common.profile.client_profile import ClientProfile
        from tencentcloud.common.profile.http_profile import HttpProfile
        from tencentcloud.common.common_client import CommonClient
        from tencentcloud.common.exception.tencent_cloud_sdk_exception import TencentCloudSDKException

        print("✅ SDK 导入成功")

        # 步骤 1: 初始化凭据
        print("\n1️⃣ 初始化凭据...")
        cred = credential.Credential(SECRET_ID, SECRET_KEY)
        print("   ✅ 凭据初始化成功")

        # 步骤 2: 配置 HTTP
        print("\n2️⃣ 配置 HTTP 选项...")
        httpProfile = HttpProfile()
        httpProfile.endpoint = "vod.tencentcloudapi.com"
        clientProfile = ClientProfile()
        clientProfile.httpProfile = httpProfile

        # 步骤 3: 构造请求参数
        print("\n3️⃣ 构造上传请求...")
        params = {
            "MediaType": "mp4",
            "MediaName": os.path.basename(video_path),
        }

        if PROCEDURE_NAME:
            params["Procedure"] = PROCEDURE_NAME
            print(f"   ✅ 任务流: {PROCEDURE_NAME}")
        else:
            print("   ℹ️ 未配置任务流，将跳过转码")

        # 步骤 4: 创建通用客户端
        print("\n4️⃣ 创建 VOD 客户端...")
        try:
            # 创建 ApplyUpload 请求
            common_client = CommonClient("vod", "2018-07-17", cred, REGION, clientProfile)
            print("   ✅ 客户端创建成功")

            # 发起 ApplyUpload 请求
            print("\n5️⃣ 申请上传...")
            params_apply = {
                "MediaType": "mp4",
                "MediaName": os.path.basename(video_path),
            }
            if PROCEDURE_NAME:
                params_apply["Procedure"] = PROCEDURE_NAME

            resp = common_client.call_api("ApplyUpload", params_apply)

            if 'VodUploadAddress' not in resp or 'VodSessionKey' not in resp:
                print(f"\n❌ 申请上传失败: {json.dumps(resp, indent=2, ensure_ascii=False)}")
                return

            upload_address = resp['VodUploadAddress']
            session_key = resp['VodSessionKey']
            file_id = resp.get('FileId', '')

            print("\n✅ 申请上传成功!")
            print(f"   FileId: {file_id}")
            print(f"   上传地址: {json.dumps(upload_address, indent=2)}")

            # 注意：实际的视频文件上传需要使用返回的地址通过 HTTP 上传
            # 这里只演示 API 调用，实际使用需要实现文件上传逻辑
            print("\n⚠️ 注意：此示例只演示 API 调用流程")
            print("   实际使用需要实现：")
            print("   1. 使用返回的 VodUploadAddress 上传文件到 COS")
            print("   2. 调用 CommitUpload 完成上传")
            print("   3. 等待转码完成")

            # 如果有任务流，显示任务流信息
            if PROCEDURE_NAME:
                print(f"\n⏳ 等待转码完成 (FileId: {file_id})...")
                print("注意：转码通常需要 1-5 分钟")
                print("\n💡 提示：")
                print("   - 你可以在控制台查看转码进度：")
                print("     https://console.cloud.tencent.com/vod/media")
                print("   - 转码完成后，MediaUrl 会更新为转码后的地址")

        except TencentCloudSDKException as e:
            print(f"\n❌ VOD API 调用失败: {e}")
            print(f"   代码: {e.code if hasattr(e, 'code') else 'N/A'}")
            print(f"   消息: {e.message if hasattr(e, 'message') else str(e)}")
            return

        print("\n" + "=" * 60)
        print("🎉 流程完成!")
        print("=" * 60)
        print("\n📝 完整说明：")
        print("   此脚本演示了使用通用 SDK 的 API 调用流程")
        print("   实际项目中需要添加：")
        print("   1. 文件上传到 COS 的逻辑")
        print("   2. CommitUpload 调用")
        print("   3. 转码状态轮询")
        print("   4. 播放地址获取")

        # 保存结果
        with open("upload_result_v2.json", "w", encoding="utf-8") as f:
            result = {
                "success": True,
                "file_id": file_id,
                "upload_address": upload_address,
                "session_key": session_key,
                "timestamp": datetime.now().isoformat(),
                "note": "此为 API 调用结果，实际使用需要实现文件上传逻辑"
            }
            json.dump(result, f, indent=2, ensure_ascii=False)
        print("\n💾 结果已保存到 upload_result_v2.json")

    except ImportError as e:
        print(f"❌ SDK 导入失败: {e}")
        print("\n请运行：pip install tencentcloud-sdk-python")
    except Exception as e:
        print(f"\n❌ 程序异常: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    main()
