"""
腾讯云 COS 图片上传工具

使用方法：
1. 安装依赖: pip install cos-python-sdk-v5 python-dotenv
2. 配置环境变量（或直接修改下方配置）
3. 调用 upload_image 函数上传图片

环境变量配置：
- TENCENT_SECRET_ID: 腾讯云 SecretId
- TENCENT_SECRET_KEY: 腾讯云 SecretKey
- TENCENT_COS_BUCKET: 存储桶名称（例如: classroom-1312406422）
- TENCENT_COS_REGION: 地域（例如: ap-guangzhou）
"""

import os
import uuid
from datetime import datetime
from typing import Optional

try:
    from qcloud_cos import CosConfig, CosS3Client
except ImportError:
    print("请先安装依赖: pip install cos-python-sdk-v5")
    raise

# 尝试从 .env 文件加载配置
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

SECRET_ID = os.getenv("TENCENT_SECRET_ID") or ""
SECRET_KEY = os.getenv("TENCENT_SECRET_KEY") or ""
BUCKET = os.getenv("TENCENT_COS_BUCKET") or ""
REGION = os.getenv("TENCENT_COS_REGION") or ""

# 初始化 COS 客户端
_cos_client: Optional[CosS3Client] = None

def get_cos_client() -> CosS3Client:
    """获取 COS 客户端单例"""
    global _cos_client
    if _cos_client is None:
        if not SECRET_ID or not SECRET_KEY or not BUCKET or not REGION:
            raise RuntimeError(
                "COS 配置不完整：需要环境变量 "
                "TENCENT_SECRET_ID/TENCENT_SECRET_KEY/TENCENT_COS_BUCKET/TENCENT_COS_REGION"
            )
        config = CosConfig(
            Region=REGION,
            SecretId=SECRET_ID,
            SecretKey=SECRET_KEY,
        )
        _cos_client = CosS3Client(config)
    return _cos_client


def upload_image(file_path: str, folder: str = "cases") -> str:
    """
    上传图片到腾讯云 COS
    
    Args:
        file_path: 本地图片文件路径
        folder: COS 中的文件夹名称（默认: cases）
    
    Returns:
        上传后的图片 URL
    
    Raises:
        FileNotFoundError: 文件不存在
        Exception: 上传失败
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"文件不存在: {file_path}")
    
    # 生成唯一文件名（保留原扩展名）
    ext = os.path.splitext(file_path)[1].lower()
    if not ext:
        ext = '.jpg'  # 默认扩展名
    
    filename = f"{uuid.uuid4().hex}{ext}"
    date_folder = datetime.now().strftime('%Y%m%d')
    key = f"{folder}/{date_folder}/{filename}"
    
    # 获取文件 MIME 类型
    mime_types = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.gif': 'image/gif',
        '.webp': 'image/webp',
        '.bmp': 'image/bmp',
    }
    content_type = mime_types.get(ext, 'application/octet-stream')
    
    # 上传文件
    client = get_cos_client()
    with open(file_path, 'rb') as f:
        response = client.put_object(
            Bucket=BUCKET,
            Body=f,
            Key=key,
            EnableMD5=False,
            ContentType=content_type,
        )
    
    # 设置公共读权限（可选）
    try:
        client.put_object_acl(
            Bucket=BUCKET,
            Key=key,
            ACL='public-read'
        )
    except Exception:
        pass  # 忽略 ACL 设置失败
    
    # 返回访问 URL
    url = f"https://{BUCKET}.cos.{REGION}.myqcloud.com/{key}"
    return url


def upload_bytes(data: bytes, filename: str, folder: str = "cases") -> str:
    """
    上传二进制数据到腾讯云 COS
    
    Args:
        data: 图片二进制数据
        filename: 文件名（用于确定扩展名）
        folder: COS 中的文件夹名称
    
    Returns:
        上传后的图片 URL
    """
    ext = os.path.splitext(filename)[1].lower() or '.jpg'
    new_filename = f"{uuid.uuid4().hex}{ext}"
    date_folder = datetime.now().strftime('%Y%m%d')
    key = f"{folder}/{date_folder}/{new_filename}"
    
    mime_types = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.gif': 'image/gif',
        '.webp': 'image/webp',
    }
    content_type = mime_types.get(ext, 'application/octet-stream')
    
    client = get_cos_client()
    client.put_object(
        Bucket=BUCKET,
        Body=data,
        Key=key,
        EnableMD5=False,
        ContentType=content_type,
    )
    
    try:
        client.put_object_acl(Bucket=BUCKET, Key=key, ACL='public-read')
    except Exception:
        pass
    
    return f"https://{BUCKET}.cos.{REGION}.myqcloud.com/{key}"


# ============ 使用示例 ============
if __name__ == "__main__":
    import sys
    
    if len(sys.argv) < 2:
        print("用法: python cos_uploader.py <图片路径> [文件夹名称]")
        print("示例: python cos_uploader.py /path/to/image.jpg cases")
        sys.exit(1)
    
    file_path = sys.argv[1]
    folder = sys.argv[2] if len(sys.argv) > 2 else "cases"
    
    try:
        url = upload_image(file_path, folder)
        print(f"✅ 上传成功!")
        print(f"📎 URL: {url}")
    except FileNotFoundError as e:
        print(f"❌ 错误: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"❌ 上传失败: {e}")
        sys.exit(1)
