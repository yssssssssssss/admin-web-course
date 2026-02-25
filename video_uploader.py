#!/usr/bin/env python3
"""
腾讯云点播视频上传转码工具
功能：
1. 从本地上传视频到腾讯云点播
2. 自动触发转码（通过任务流）
3. 获取转码后的视频播放地址
"""

import os
import sys
import time
import json
from typing import Optional, Dict, Any
from pathlib import Path


class TencentVODUploader:
    """腾讯云点播上传器"""

    def __init__(self, secret_id: str, secret_key: str, region: str = "ap-guangzhou"):
        """
        初始化上传器

        Args:
            secret_id: 腾讯云 API 密钥 ID
            secret_key: 腾讯云 API 密钥 Key
            region: 地域，如 ap-guangzhou, ap-beijing 等
        """
        self.secret_id = secret_id
        self.secret_key = secret_key
        self.region = region
        self.file_id = None
        self.media_url = None

        try:
            from qcloud_vod.vod_upload_client import VodUploadClient
            from qcloud_vod.model import VodUploadRequest
            self.VodUploadClient = VodUploadClient
            self.VodUploadRequest = VodUploadRequest
            self.client = VodUploadClient(secret_id, secret_key)
        except ImportError:
            print("❌ 错误：未安装 qcloud-vod-python-sdk")
            print("\n请运行以下命令安装：")
            print("pip install qcloud-vod-python-sdk")
            sys.exit(1)

    def upload_video(
        self,
        video_path: str,
        procedure_name: Optional[str] = None,
        cover_path: Optional[str] = None,
        storage_region: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        上传视频到腾讯云点播

        Args:
            video_path: 本地视频文件路径
            procedure_name: 任务流名称（用于转码）
            cover_path: 封面图片路径（可选）
            storage_region: 存储地域（可选）

        Returns:
            包含上传结果的字典
        """
        # 检查文件是否存在
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"视频文件不存在: {video_path}")

        print(f"📹 开始上传视频: {video_path}")
        print(f"📏 文件大小: {self._format_size(os.path.getsize(video_path))}")

        # 构造上传请求
        request = self.VodUploadRequest()
        request.MediaFilePath = video_path

        # 设置任务流（触发转码）
        if procedure_name:
            request.Procedure = procedure_name
            print(f"🔄 将使用任务流: {procedure_name}")

        # 设置封面上传
        if cover_path and os.path.exists(cover_path):
            request.CoverFilePath = cover_path
            print(f"🖼️ 封面图片: {cover_path}")

        # 设置存储地域
        if storage_region:
            request.StorageRegion = storage_region
            print(f"📦 存储地域: {storage_region}")

        # 执行上传
        try:
            print("\n⏳ 正在上传中...")
            response = self.client.upload(self.region, request)

            self.file_id = response.FileId
            self.media_url = response.MediaUrl

            result = {
                "success": True,
                "file_id": response.FileId,
                "media_url": response.MediaUrl,
                "cover_url": getattr(response, 'CoverUrl', None),
                "request_id": response.RequestId
            }

            print("\n✅ 上传成功!")
            print(f"   FileId: {response.FileId}")
            print(f"   媒体地址: {response.MediaUrl}")
            if hasattr(response, 'CoverUrl') and response.CoverUrl:
                print(f"   封面地址: {response.CoverUrl}")

            return result

        except Exception as e:
            error_msg = f"上传失败: {str(e)}"
            print(f"\n❌ {error_msg}")
            return {"success": False, "error": error_msg}

    def wait_for_transcode(
        self,
        file_id: str,
        timeout: int = 300,
        interval: int = 10
    ) -> Dict[str, Any]:
        """
        等待转码完成并获取最终播放地址

        Args:
            file_id: 视频文件 ID
            timeout: 超时时间（秒）
            interval: 查询间隔（秒）

        Returns:
            转码结果
        """
        print(f"\n🔄 开始等待转码完成 (FileId: {file_id})")
        print(f"⏱️ 超时时间: {timeout} 秒，查询间隔: {interval} 秒")

        start_time = time.time()

        try:
            from qcloud_vod.vod_api_client import VodApiClient
            from qcloud_vod.model import DescribeMediaInfosRequest

            # 初始化 API 客户端
            api_client = VodApiClient(self.secret_id, self.secret_key)

            while time.time() - start_time < timeout:
                try:
                    # 查询媒体信息
                    request = DescribeMediaInfosRequest()
                    request.FileIds = [file_id]

                    response = api_client.describeMediaInfos(self.region, request)

                    if response.MediaInfoSet:
                        media_info = response.MediaInfoSet[0]
                        basic_info = media_info.BasicInfo
                        transcode_info = media_info.TranscodeInfo

                        # 检查转码状态
                        if transcodeInfo := getattr(transcode_info, 'TranscodeSet', []):
                            for transcode in transcodeInfo:
                                if hasattr(transcode, 'Url') and transcode.Url:
                                    status = getattr(transcode, 'Status', 'Unknown')

                                    if status == 'Success':
                                        duration = getattr(basic_info, 'Duration', 0)
                                        print(f"\n✅ 转码完成!")
                                        print(f"   播放地址: {transcode.Url}")
                                        print(f"   时长: {duration} 秒")

                                        return {
                                            "success": True,
                                            "status": "Success",
                                            "play_url": transcode.Url,
                                            "duration": duration,
                                            "file_id": file_id
                                        }
                                    elif status == 'Failed':
                                        print(f"\n❌ 转码失败")
                                        return {
                                            "success": False,
                                            "status": "Failed",
                                            "file_id": file_id
                                        }
                                    else:
                                        print(f"⏳ 转码中... 状态: {status}")

                    # 等待一段时间再查询
                    time.sleep(interval)

                except Exception as e:
                    print(f"⚠️ 查询转码状态失败: {e}")
                    time.sleep(interval)

            # 超时
            print(f"\n⏰ 等待转码超时")
            return {
                "success": False,
                "status": "Timeout",
                "file_id": file_id
            }

        except ImportError:
            print("❌ 需要额外安装 API 客户端依赖")
            return {"success": False, "error": "Missing API client"}

    def upload_and_transcode(
        self,
        video_path: str,
        procedure_name: Optional[str] = None,
        cover_path: Optional[str] = None,
        wait_for_transcode: bool = True,
        transcode_timeout: int = 300
    ) -> Dict[str, Any]:
        """
        完整流程：上传 + 转码 + 获取 URL

        Args:
            video_path: 视频路径
            procedure_name: 任务流名称
            cover_path: 封面路径
            wait_for_transcode: 是否等待转码完成
            transcode_timeout: 转码超时时间

        Returns:
            完整结果
        """
        print("=" * 60)
        print("🚀 腾讯云点播上传转码工具")
        print("=" * 60)

        # 步骤 1: 上传视频
        upload_result = self.upload_video(
            video_path=video_path,
            procedure_name=procedure_name,
            cover_path=cover_path
        )

        if not upload_result["success"]:
            return upload_result

        file_id = upload_result["file_id"]

        # 步骤 2: 等待转码完成
        if wait_for_transcode:
            transcode_result = self.wait_for_transcode(file_id, timeout=transcode_timeout)

            # 合并结果
            upload_result.update(transcode_result)

        return upload_result

    def _format_size(self, size_bytes: int) -> str:
        """格式化文件大小显示"""
        if size_bytes < 1024:
            return f"{size_bytes} B"
        elif size_bytes < 1024 ** 2:
            return f"{size_bytes / 1024:.2f} KB"
        elif size_bytes < 1024 ** 3:
            return f"{size_bytes / (1024 ** 2):.2f} MB"
        else:
            return f"{size_bytes / (1024 ** 3):.2f} GB"


def main():
    """主函数 - 示例用法"""

    # 配置项 - 建议使用环境变量
    SECRET_ID = os.getenv("TENCENT_SECRET_ID") or ""
    SECRET_KEY = os.getenv("TENCENT_SECRET_KEY") or ""
    PROCEDURE_NAME = os.getenv("TENCENT_PROCEDURE_NAME") or ""  # 任务流名称（可选）
    REGION = os.getenv("TENCENT_REGION") or "ap-guangzhou"

    # 要上传的视频路径
    VIDEO_PATH = "./test_videos/sample.mp4"

    # 检查是否提供了自定义参数
    if len(sys.argv) > 1:
        VIDEO_PATH = sys.argv[1]
    if len(sys.argv) > 2:
        SECRET_ID = sys.argv[2]
    if len(sys.argv) > 3:
        SECRET_KEY = sys.argv[3]
    if len(sys.argv) > 4:
        PROCEDURE_NAME = sys.argv[4]
    if len(sys.argv) > 5:
        REGION = sys.argv[5]

    # 验证配置
    if not SECRET_ID or not SECRET_KEY:
        print("❌ 缺少腾讯云密钥环境变量")
        print("请设置：TENCENT_SECRET_ID / TENCENT_SECRET_KEY（可选：TENCENT_REGION、TENCENT_PROCEDURE_NAME）")
        print("\n也可通过命令行参数传入：")
        print("python video_uploader.py <videoPath> <secretId> <secretKey> [procedureName] [region]")
        return

    # 创建上传器实例
    uploader = TencentVODUploader(SECRET_ID, SECRET_KEY, region=REGION)

    try:
        # 执行上传转码流程
        result = uploader.upload_and_transcode(
            video_path=VIDEO_PATH,
            procedure_name=PROCEDURE_NAME,
            wait_for_transcode=True,
            transcode_timeout=300
        )

        # 输出结果
        print("\n" + "=" * 60)
        print("📊 流程执行结果")
        print("=" * 60)

        if result["success"]:
            print("✅ 成功!")
            print(json.dumps(result, indent=2, ensure_ascii=False))
        else:
            print("❌ 失败!")
            print(json.dumps(result, indent=2, ensure_ascii=False))

    except Exception as e:
        print(f"\n❌ 程序异常: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    main()
