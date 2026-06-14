# 接入其他项目指引

这份工具包适合接入：

- Python 脚本项目
- Node.js 脚本项目
- Flask / FastAPI / Django 后端
- Express / Koa / NestJS 后端
- 定时任务、管理后台、内容运营脚本

不建议直接接入：

- 纯前端项目

原因很简单：腾讯云密钥必须只存在于服务端。

---

## 一、迁移步骤

### 方案 A：直接复制整个文件夹

把 `tencent_cos_upload_kit` 整个目录复制到目标项目，例如：

```text
your-project/
├── app/
├── tools/
│   └── tencent_cos_upload_kit/
│       ├── cos_uploader.py
│       ├── cos_uploader.js
│       ├── __init__.py
│       ├── README.md
│       ├── INTEGRATION_GUIDE.md
│       ├── .env.example
│       ├── requirements.txt
│       └── package.json
```

然后按你使用的语言安装依赖：

```bash
pip install -r tools/tencent_cos_upload_kit/requirements.txt
npm install --prefix tools/tencent_cos_upload_kit
```

---

## 二、最常见的三种接入方式

### 1. 在普通 Python 服务里直接调用

```python
from tools.tencent_cos_upload_kit.cos_uploader import upload_file

result = upload_file("/tmp/banner.jpg", folder="banners")
image_url = result["url"]
```

---

### 2. 在 FastAPI 中接入

```python
from fastapi import FastAPI, UploadFile, File
from cos_uploader import upload_bytes

app = FastAPI()

@app.post("/upload")
async def upload(file: UploadFile = File(...)):
    data = await file.read()
    result = upload_bytes(data, filename=file.filename, folder="uploads")
    return {"url": result["url"], "key": result["key"]}
```

---

### 3. 在 Flask 中接入

```python
from flask import Flask, request, jsonify
from cos_uploader import upload_bytes

app = Flask(__name__)

@app.post("/upload")
def upload():
    file = request.files["file"]
    result = upload_bytes(file.read(), filename=file.filename, folder="uploads")
    return jsonify(result)
```

---

### 4. 在 Express 中接入

```js
const express = require("express");
const multer = require("multer");
const { uploadBuffer } = require("./tools/tencent_cos_upload_kit/cos_uploader");

const app = express();
const upload = multer();

app.post("/upload", upload.single("file"), async (req, res) => {
  const result = await uploadBuffer(req.file.buffer, req.file.originalname, {
    folder: "uploads",
  });
  res.json({ url: result.url, key: result.key });
});
```

---

## 三、和当前项目保持一致的点

这份工具包刻意保留了当前项目的几个关键约定：

1. 环境变量命名兼容：
   - `TENCENT_COS_BUCKET`
   - `TENCENT_COS_REGION`
   - 兼容旧名 `COS_BUCKET` / `COS_REGION`

2. URL 规则一致：

```text
https://{bucket}.cos.{region}.myqcloud.com/{key}
```

3. key 生成风格一致：

```text
{folder}/{timestamp}-{filename}
```

这意味着你后续迁移时，数据库里图片 URL 的风格也能保持统一。

---

## 四、你在其他项目里通常还要做的事

### 1. 文件类型校验

当前工具包负责上传，不负责业务校验。  
在接入项目中建议自己补上：

- 只允许图片：`image/jpeg`、`image/png`、`image/webp`
- 限制大小：例如 5MB / 10MB

---

### 2. 业务目录约定

建议按业务拆 folder：

- `avatars`
- `covers`
- `community`
- `cases`
- `uploads`

这样后面排查和清理都简单。

---

### 3. 是否公开读

默认会尝试设置 `public-read`。  
如果你的桶策略不允许公开读：

- 用 `--private`
- 或调用 `upload_file(..., public_read=False)`
- 或调用 `uploadFile(..., { publicRead: false })`

然后改成你自己的签名 URL / 私有访问方案。

---

## 五、不要这么接

### 错误方式：前端直接放 SecretId / SecretKey

这是泄密。

正确方式：

- 前端把文件传给你自己的后端
- 后端再调用 `cos_uploader.py`

---

## 六、推荐接入清单

迁移到其他项目时，建议至少确认这几项：

- [ ] 已配置 `TENCENT_SECRET_ID`
- [ ] 已配置 `TENCENT_SECRET_KEY`
- [ ] 已配置 `TENCENT_COS_BUCKET`
- [ ] 已配置 `TENCENT_COS_REGION`
- [ ] 已安装 `cos-python-sdk-v5`
- [ ] 已在业务层做文件类型校验
- [ ] 已在业务层做文件大小限制
- [ ] 已决定是否公开读

---

## 七、如果你后面想继续扩展

当前已内置：

1. 上传
2. 删除
3. 检查是否存在
4. 生成签名 URL

后续还值得继续扩展的方向：

1. 批量上传
2. 图片压缩/缩略图
3. 自定义 CDN 域名返回
4. 目录清理和生命周期管理
