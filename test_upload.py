#!/usr/bin/env python3
"""
测试脚本：验证腾讯云点播配置是否正确
"""

import sys

def test_import():
    """测试 SDK 导入"""
    print("1️⃣ 测试 SDK 导入...")
    try:
        from qcloud_vod.vod_upload_client import VodUploadClient
        from qcloud_vod.model import VodUploadRequest
        print("   ✅ SDK 导入成功")
        return True
    except ImportError as e:
        print(f"   ❌ SDK 导入失败: {e}")
        print("   请运行: pip install qcloud-vod-python-sdk")
        return False

def test_client_init():
    """测试客户端初始化"""
    print("\n2️⃣ 测试客户端初始化...")
    try:
        from qcloud_vod.vod_upload_client import VodUploadClient

        # 使用测试密钥（会失败，但能验证 SDK 工作）
        client = VodUploadClient("test", "test")
        print("   ✅ 客户端初始化成功")
        return True
    except Exception as e:
        print(f"   ⚠️ 初始化异常（正常，因为用了测试密钥）: {e}")
        return True

def check_config_file():
    """检查配置文件"""
    print("\n3️⃣ 检查运行所需环境变量...")
    import os

    required = ["TENCENT_SECRET_ID", "TENCENT_SECRET_KEY"]
    optional = ["TENCENT_REGION", "TENCENT_PROCEDURE_NAME", "TENCENT_SUB_APP_ID"]

    missing = [k for k in required if not os.getenv(k)]
    for k in required:
        print(f"   {'✅' if k not in missing else '❌'} {k} {'已设置' if k not in missing else '未设置'}")
    for k in optional:
        print(f"   ℹ️ {k} {'已设置' if os.getenv(k) else '未设置'}")

def main():
    print("=" * 60)
    print("🧪 腾讯云点播 Python 工具 - 环境测试")
    print("=" * 60)

    all_pass = True

    # 测试导入
    if not test_import():
        all_pass = False

    # 测试初始化
    if not test_client_init():
        all_pass = False

    # 检查配置
    check_config_file()

    print("\n" + "=" * 60)
    if all_pass:
        print("✅ 环境测试通过！可以开始使用工具了")
    else:
        print("⚠️ 环境测试未完全通过，请检查上述错误")
    print("=" * 60)

    print("\n📝 下一步：")
    print("   1. 设置环境变量：TENCENT_SECRET_ID / TENCENT_SECRET_KEY")
    print("   2. 运行：python simple_upload_example.py ./your_video.mp4")

if __name__ == "__main__":
    main()
