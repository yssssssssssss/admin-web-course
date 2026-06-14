"""
Tencent COS toolkit.

目标：
- 从当前项目的 COS 上传实现中抽出一个可迁移的 Python 单文件工具
- 同时提供 upload / delete / exists / sign-url 常用能力
- 适合脚本、后端服务、定时任务等场景复用

依赖：
    pip install -r requirements.txt

环境变量：
    TENCENT_SECRET_ID=xxx
    TENCENT_SECRET_KEY=xxx
    TENCENT_COS_BUCKET=example-1234567890
    TENCENT_COS_REGION=ap-guangzhou
"""

from __future__ import annotations

import argparse
import mimetypes
import os
import time
from urllib.parse import urlparse
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover
    load_dotenv = None

try:
    from qcloud_cos import CosConfig, CosS3Client
except ImportError as exc:  # pragma: no cover
    raise RuntimeError("请先安装依赖: pip install -r requirements.txt") from exc


if load_dotenv is not None:
    load_dotenv()


@dataclass(frozen=True)
class CosSettings:
    secret_id: str
    secret_key: str
    bucket: str
    region: str


def get_settings() -> CosSettings:
    secret_id = os.getenv("TENCENT_SECRET_ID", "").strip()
    secret_key = os.getenv("TENCENT_SECRET_KEY", "").strip()
    bucket = (
        os.getenv("TENCENT_COS_BUCKET", "").strip()
        or os.getenv("COS_BUCKET", "").strip()
    )
    region = (
        os.getenv("TENCENT_COS_REGION", "").strip()
        or os.getenv("COS_REGION", "").strip()
    )

    if not secret_id or not secret_key or not bucket or not region:
        raise RuntimeError(
            "COS 配置不完整，需要："
            "TENCENT_SECRET_ID / TENCENT_SECRET_KEY / "
            "TENCENT_COS_BUCKET(或 COS_BUCKET) / "
            "TENCENT_COS_REGION(或 COS_REGION)"
        )

    return CosSettings(
        secret_id=secret_id,
        secret_key=secret_key,
        bucket=bucket,
        region=region,
    )


def get_cos_client(settings: Optional[CosSettings] = None) -> CosS3Client:
    config = settings or get_settings()
    cos_config = CosConfig(
        Region=config.region,
        SecretId=config.secret_id,
        SecretKey=config.secret_key,
    )
    return CosS3Client(cos_config)


def build_cos_key(folder: str, filename: str) -> str:
    clean_folder = folder.strip("/ ") or "uploads"
    safe_name = filename.replace(" ", "-")
    timestamp_ms = int(time.time() * 1000)
    return f"{clean_folder}/{timestamp_ms}-{safe_name}"


def build_cos_url(key: str, settings: Optional[CosSettings] = None) -> str:
    config = settings or get_settings()
    return f"https://{config.bucket}.cos.{config.region}.myqcloud.com/{key}"


def extract_cos_key(value: str, settings: Optional[CosSettings] = None) -> str:
    text = value.strip()
    if not text:
        raise ValueError("key 不能为空")

    if "://" not in text:
        return text.lstrip("/")

    parsed = urlparse(text)
    if not parsed.path:
        raise ValueError(f"无法从 URL 提取 key: {value}")

    config = settings or get_settings()
    expected_host = f"{config.bucket}.cos.{config.region}.myqcloud.com"
    if parsed.netloc and parsed.netloc != expected_host:
        return parsed.path.lstrip("/")

    return parsed.path.lstrip("/")


def _guess_content_type(filename: str) -> str:
    content_type, _ = mimetypes.guess_type(filename)
    return content_type or "application/octet-stream"


def upload_bytes(
    data: bytes,
    filename: str,
    folder: str = "uploads",
    public_read: bool = True,
    settings: Optional[CosSettings] = None,
) -> dict:
    config = settings or get_settings()
    client = get_cos_client(config)
    key = build_cos_key(folder, filename)
    content_type = _guess_content_type(filename)

    client.put_object(
        Bucket=config.bucket,
        Body=data,
        Key=key,
        EnableMD5=False,
        ContentType=content_type,
    )

    if public_read:
        try:
            client.put_object_acl(
                Bucket=config.bucket,
                Key=key,
                ACL="public-read",
            )
        except Exception:
            pass

    return {
        "key": key,
        "url": build_cos_url(key, config),
        "bucket": config.bucket,
        "region": config.region,
        "content_type": content_type,
    }


def upload_file(
    file_path: str,
    folder: str = "uploads",
    public_read: bool = True,
    settings: Optional[CosSettings] = None,
) -> dict:
    path = Path(file_path)
    if not path.exists() or not path.is_file():
        raise FileNotFoundError(f"文件不存在: {file_path}")

    data = path.read_bytes()
    return upload_bytes(
        data=data,
        filename=path.name,
        folder=folder,
        public_read=public_read,
        settings=settings,
    )


def delete_object(key: str, settings: Optional[CosSettings] = None) -> dict:
    config = settings or get_settings()
    client = get_cos_client(config)
    normalized_key = extract_cos_key(key, config)
    client.delete_object(Bucket=config.bucket, Key=normalized_key)
    return {
        "key": normalized_key,
        "deleted": True,
        "bucket": config.bucket,
        "region": config.region,
    }


def object_exists(key: str, settings: Optional[CosSettings] = None) -> bool:
    config = settings or get_settings()
    client = get_cos_client(config)
    normalized_key = extract_cos_key(key, config)
    try:
        client.head_object(Bucket=config.bucket, Key=normalized_key)
        return True
    except Exception:
        return False


def generate_signed_url(
    key: str,
    expires: int = 600,
    method: str = "GET",
    settings: Optional[CosSettings] = None,
) -> dict:
    config = settings or get_settings()
    client = get_cos_client(config)
    normalized_key = extract_cos_key(key, config)
    url = client.get_presigned_url(
        Method=method.upper(),
        Bucket=config.bucket,
        Key=normalized_key,
        Expired=expires,
    )
    return {
        "key": normalized_key,
        "url": url,
        "method": method.upper(),
        "expires": expires,
        "bucket": config.bucket,
        "region": config.region,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="腾讯云 COS 工具")
    subparsers = parser.add_subparsers(dest="command", required=True)

    upload_parser = subparsers.add_parser("upload", help="上传本地文件")
    upload_parser.add_argument("file", help="本地文件路径")
    upload_parser.add_argument(
        "--folder",
        default="uploads",
        help="COS 内的目录前缀，默认 uploads",
    )
    upload_parser.add_argument(
        "--private",
        action="store_true",
        help="不要额外设置 public-read ACL",
    )

    delete_parser = subparsers.add_parser("delete", help="删除对象")
    delete_parser.add_argument("key", help="对象 key 或完整 URL")

    exists_parser = subparsers.add_parser("exists", help="检查对象是否存在")
    exists_parser.add_argument("key", help="对象 key 或完整 URL")

    sign_parser = subparsers.add_parser("sign-url", help="生成签名 URL")
    sign_parser.add_argument("key", help="对象 key 或完整 URL")
    sign_parser.add_argument(
        "--expires",
        type=int,
        default=600,
        help="签名 URL 过期秒数，默认 600",
    )
    sign_parser.add_argument(
        "--method",
        default="GET",
        help="签名 URL 对应 HTTP 方法，默认 GET",
    )

    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if args.command == "upload":
        result = upload_file(
            file_path=args.file,
            folder=args.folder,
            public_read=not args.private,
        )
        print("上传成功")
        print(f"url: {result['url']}")
        print(f"key: {result['key']}")
        return 0

    if args.command == "delete":
        result = delete_object(args.key)
        print("删除成功")
        print(f"key: {result['key']}")
        return 0

    if args.command == "exists":
        exists = object_exists(args.key)
        print("存在" if exists else "不存在")
        return 0 if exists else 1

    if args.command == "sign-url":
        result = generate_signed_url(
            key=args.key,
            expires=args.expires,
            method=args.method,
        )
        print("生成成功")
        print(f"url: {result['url']}")
        print(f"key: {result['key']}")
        print(f"method: {result['method']}")
        print(f"expires: {result['expires']}")
        return 0

    raise RuntimeError(f"未知命令: {args.command}")


if __name__ == "__main__":
    raise SystemExit(main())
