#!/bin/bash
# 自动激活虚拟环境并运行测试脚本

cd "$(dirname "$0")"

# 检查虚拟环境是否存在
if [ ! -d "venv" ]; then
    echo "❌ 虚拟环境不存在，正在创建..."
    python3 -m venv venv
    source venv/bin/activate
    pip install -q vod-python-sdk tencentcloud-sdk-python
    echo "✅ 虚拟环境创建完成"
else
    # 激活虚拟环境
    source venv/bin/activate
fi

# 运行测试脚本
python3 test.py

# 退出虚拟环境（可选）
# deactivate

