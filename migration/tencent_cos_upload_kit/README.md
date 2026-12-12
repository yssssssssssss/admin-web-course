# Tencent COS Upload Kit

这是一个从当前项目中抽离出来的**可迁移 COS 上传工具包**，方便你复制到别的项目继续用。

## 目录结构

```text
tencent_cos_upload_kit/
├── cos_uploader.py
├── cos_uploader.js
├── __init__.py
├── README.md
├── INTEGRATION_GUIDE.md
├── .env.example
├── requirements.txt
└── package.json
```

## 它做了什么

- 使用腾讯云 COS 上传文件
- 提供 Python + Node.js 两套版本
- 提供完整常用能力：
  - upload
  - delete
  - exists
  - sign-url
- 兼容当前项目使用的环境变量命名
- 生成和当前项目一致风格的 key：
  - `uploads/时间戳-文件名`
  - `covers/时间戳-文件名`
- 返回可直接存库的公开 URL

## 快速开始

### Python 安装

```bash
pip install -r requirements.txt
```

### Node.js 安装

```bash
npm install
```

### 配置环境变量

复制 `.env.example` 为 `.env`，填写：

```env
TENCENT_SECRET_ID=你的SecretId
TENCENT_SECRET_KEY=你的SecretKey
TENCENT_COS_BUCKET=你的Bucket
TENCENT_COS_REGION=ap-guangzhou
```

## 命令行使用

### Python 上传

```bash
python cos_uploader.py upload ./demo.jpg --folder covers
```

### Python 删除

```bash
python cos_uploader.py delete covers/1742012345678-demo.jpg
```

### Python 判断是否存在

```bash
python cos_uploader.py exists covers/1742012345678-demo.jpg
```

### Python 生成签名 URL

```bash
python cos_uploader.py sign-url covers/1742012345678-demo.jpg --expires 1200 --method GET
```

### Node.js 上传

```bash
node cos_uploader.js upload ./demo.jpg --folder covers
```

### Node.js 删除

```bash
node cos_uploader.js delete covers/1742012345678-demo.jpg
```

### Node.js 判断是否存在

```bash
node cos_uploader.js exists covers/1742012345678-demo.jpg
```

### Node.js 生成签名 URL

```bash
node cos_uploader.js sign-url covers/1742012345678-demo.jpg --expires 1200 --method GET
```

## Python 代码中调用

```python
from cos_uploader import (
    delete_object,
    generate_signed_url,
    object_exists,
    upload_bytes,
    upload_file,
)

result = upload_file("./demo.png", folder="covers")
print(result["url"])

result2 = upload_bytes(b"hello", filename="a.txt", folder="tmp")
print(result2["key"])

print(object_exists(result["key"]))
print(generate_signed_url(result["key"], expires=600)["url"])
print(delete_object(result["key"]))
```

## Node.js 代码中调用

`cos_uploader.js` 使用 ES 模块。下面的 CommonJS 示例已在 Node.js 22.23.5 验证。如果运行时无法用 `require` 加载 ES 模块，可在异步函数内使用 `await import("./cos_uploader.js")`。

```js
const {
  deleteObject,
  generateSignedUrl,
  objectExists,
  uploadBuffer,
  uploadFile,
} = require("./cos_uploader");

async function run() {
  const result = await uploadFile("./demo.png", { folder: "covers" });
  console.log(result.url);

  const result2 = await uploadBuffer(Buffer.from("hello"), "a.txt", { folder: "tmp" });
  console.log(result2.key);

  console.log(await objectExists(result.key));
  console.log((await generateSignedUrl(result.key, { expires: 600 })).url);
  console.log(await deleteObject(result.key));
}

run();
```

## 返回值示例

上传类接口返回：

```python
{
    "key": "covers/1742012345678-demo.jpg",
    "url": "https://bucket.cos.ap-guangzhou.myqcloud.com/covers/1742012345678-demo.jpg",
    "bucket": "bucket",
    "region": "ap-guangzhou",
    "content_type": "image/jpeg",
}
```

签名 URL 返回：

```python
{
    "key": "covers/1742012345678-demo.jpg",
    "url": "https://bucket.cos.ap-guangzhou.myqcloud.com/...",
    "method": "GET",
    "expires": 600,
    "bucket": "bucket",
    "region": "ap-guangzhou",
}
```

## 安全提醒

- `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY` 只能放在服务端
- 不要在前端浏览器里直接使用这份脚本
- 如果你不希望文件公开访问，可在上传时加 `--private`

## 接入其他项目

见：[`INTEGRATION_GUIDE.md`](./INTEGRATION_GUIDE.md)
