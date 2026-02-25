#!/bin/bash

echo "🚀 腾讯云点播 Python 工具 - 快速开始"
echo "===================================="
echo

# 检查 Python 是否安装
if ! command -v python3 &> /dev/null; then
    echo "❌ Python3 未安装，请先安装 Python3"
    exit 1
fi

# 安装依赖
echo "📦 安装 Python 依赖..."
pip3 install -r requirements.txt

echo
echo "✅ 依赖安装完成!"
echo
echo "📝 下一步："
echo "   1. 设置环境变量：TENCENT_SECRET_ID / TENCENT_SECRET_KEY（可选：TENCENT_REGION、TENCENT_PROCEDURE_NAME）"
echo "   2. 运行示例：python3 simple_upload_example.py ./your_video.mp4"
echo
echo "📚 详细文档：README_VIDEO_UPLOADER.md"
echo "🔧 完整功能：video_uploader.py"
