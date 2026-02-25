#!/bin/bash
# 设置测试环境的脚本

echo "🔧 正在设置 Python 测试环境..."

# 检查是否已有虚拟环境
if [ ! -d "venv" ]; then
    echo "📦 创建虚拟环境..."
    python3 -m venv venv
fi

# 激活虚拟环境
echo "✅ 激活虚拟环境..."
source venv/bin/activate

# 安装依赖
echo "📥 安装依赖包..."
pip install -q vod-python-sdk tencentcloud-sdk-python

echo "✅ 环境设置完成！"
echo ""
echo "使用方法："
echo "1. 激活虚拟环境: source venv/bin/activate"
echo "2. 运行测试脚本: python3 test.py"
echo "3. 退出虚拟环境: deactivate"

