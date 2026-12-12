#!/usr/bin/env node
/*
 * Tencent COS toolkit (Node.js 单文件版)
 *
 * 功能：
 * - upload
 * - delete
 * - exists
 * - sign-url
 *
 * 依赖：
 *   npm install
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import COS from "cos-nodejs-sdk-v5";

// Keep optional dotenv loading synchronous for CommonJS consumers.
const require = createRequire(import.meta.url);
try {
  require("dotenv").config();
} catch {
  // dotenv 是可选依赖；没安装时仍允许通过系统环境变量运行
}

function getSettings() {
  const secretId = (process.env.TENCENT_SECRET_ID || "").trim();
  const secretKey = (process.env.TENCENT_SECRET_KEY || "").trim();
  const bucket =
    (process.env.TENCENT_COS_BUCKET || "").trim() ||
    (process.env.COS_BUCKET || "").trim();
  const region =
    (process.env.TENCENT_COS_REGION || "").trim() ||
    (process.env.COS_REGION || "").trim();

  if (!secretId || !secretKey || !bucket || !region) {
    throw new Error(
      "COS 配置不完整，需要：TENCENT_SECRET_ID / TENCENT_SECRET_KEY / " +
        "TENCENT_COS_BUCKET(或 COS_BUCKET) / TENCENT_COS_REGION(或 COS_REGION)"
    );
  }

  return { secretId, secretKey, bucket, region };
}

function getCosClient(settings = getSettings()) {
  return new COS({
    SecretId: settings.secretId,
    SecretKey: settings.secretKey,
  });
}

function buildCosKey(folder, filename) {
  const cleanFolder = String(folder || "uploads").replace(/^\/+|\/+$/g, "") || "uploads";
  const safeName = String(filename).replace(/\s+/g, "-");
  return `${cleanFolder}/${Date.now()}-${safeName}`;
}

function buildCosUrl(key, settings = getSettings()) {
  return `https://${settings.bucket}.cos.${settings.region}.myqcloud.com/${key}`;
}

function extractCosKey(value) {
  const text = String(value || "").trim();
  if (!text) {
    throw new Error("key 不能为空");
  }

  if (!text.includes("://")) {
    return text.replace(/^\/+/, "");
  }

  const parsed = new URL(text);
  return parsed.pathname.replace(/^\/+/, "");
}

function guessContentType(filename) {
  const ext = path.extname(filename).toLowerCase();
  const map = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".bmp": "image/bmp",
    ".svg": "image/svg+xml",
    ".txt": "text/plain",
    ".json": "application/json",
    ".pdf": "application/pdf",
    ".mp4": "video/mp4",
  };
  return map[ext] || "application/octet-stream";
}

async function uploadBuffer(buffer, filename, options = {}) {
  const { folder = "uploads", publicRead = true, settings = getSettings() } = options;
  const client = getCosClient(settings);
  const key = buildCosKey(folder, filename);
  const contentType = guessContentType(filename);

  await new Promise((resolve, reject) => {
    client.putObject(
      {
        Bucket: settings.bucket,
        Region: settings.region,
        Key: key,
        Body: buffer,
        ContentLength: buffer.length,
        ContentType: contentType,
      },
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });

  if (publicRead) {
    await new Promise((resolve) => {
      client.putObjectAcl(
        {
          Bucket: settings.bucket,
          Region: settings.region,
          Key: key,
          ACL: "public-read",
        },
        () => resolve()
      );
    });
  }

  return {
    key,
    url: buildCosUrl(key, settings),
    bucket: settings.bucket,
    region: settings.region,
    contentType,
  };
}

async function uploadFile(filePath, options = {}) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`文件不存在: ${filePath}`);
  }
  const buffer = fs.readFileSync(absPath);
  return uploadBuffer(buffer, path.basename(absPath), options);
}

async function deleteObject(keyOrUrl, settings = getSettings()) {
  const client = getCosClient(settings);
  const key = extractCosKey(keyOrUrl);
  await new Promise((resolve, reject) => {
    client.deleteObject(
      {
        Bucket: settings.bucket,
        Region: settings.region,
        Key: key,
      },
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });
  return { key, deleted: true, bucket: settings.bucket, region: settings.region };
}

async function objectExists(keyOrUrl, settings = getSettings()) {
  const client = getCosClient(settings);
  const key = extractCosKey(keyOrUrl);
  return new Promise((resolve) => {
    client.headObject(
      {
        Bucket: settings.bucket,
        Region: settings.region,
        Key: key,
      },
      (err) => resolve(!err)
    );
  });
}

async function generateSignedUrl(keyOrUrl, options = {}) {
  const {
    settings = getSettings(),
    expires = 600,
    method = "GET",
  } = options;
  const client = getCosClient(settings);
  const key = extractCosKey(keyOrUrl);

  const url = await new Promise((resolve, reject) => {
    client.getObjectUrl(
      {
        Bucket: settings.bucket,
        Region: settings.region,
        Key: key,
        Sign: true,
        Expires: expires,
        Method: method.toUpperCase(),
      },
      (err, data) => {
        if (err || !data || !data.Url) reject(err || new Error("生成签名 URL 失败"));
        else resolve(data.Url);
      }
    );
  });

  return {
    key,
    url,
    method: method.toUpperCase(),
    expires,
    bucket: settings.bucket,
    region: settings.region,
  };
}

function printUsage() {
  console.log(`用法:
  node cos_uploader.js upload <file> [--folder covers] [--private]
  node cos_uploader.js delete <key-or-url>
  node cos_uploader.js exists <key-or-url>
  node cos_uploader.js sign-url <key-or-url> [--expires 600] [--method GET]`);
}

function readFlag(argv, name, fallback) {
  const idx = argv.indexOf(name);
  if (idx === -1 || idx === argv.length - 1) return fallback;
  return argv[idx + 1];
}

function hasFlag(argv, name) {
  return argv.includes(name);
}

async function main() {
  const [, , command, target, ...rest] = process.argv;
  if (!command) {
    printUsage();
    process.exit(1);
  }

  if (command === "upload") {
    if (!target) {
      printUsage();
      process.exit(1);
    }
    const folder = readFlag(rest, "--folder", "uploads");
    const result = await uploadFile(target, {
      folder,
      publicRead: !hasFlag(rest, "--private"),
    });
    console.log("上传成功");
    console.log(`url: ${result.url}`);
    console.log(`key: ${result.key}`);
    return;
  }

  if (command === "delete") {
    if (!target) {
      printUsage();
      process.exit(1);
    }
    const result = await deleteObject(target);
    console.log("删除成功");
    console.log(`key: ${result.key}`);
    return;
  }

  if (command === "exists") {
    if (!target) {
      printUsage();
      process.exit(1);
    }
    const exists = await objectExists(target);
    console.log(exists ? "存在" : "不存在");
    process.exit(exists ? 0 : 1);
  }

  if (command === "sign-url") {
    if (!target) {
      printUsage();
      process.exit(1);
    }
    const expires = Number(readFlag(rest, "--expires", "600"));
    const method = readFlag(rest, "--method", "GET");
    const result = await generateSignedUrl(target, { expires, method });
    console.log("生成成功");
    console.log(`url: ${result.url}`);
    console.log(`key: ${result.key}`);
    console.log(`method: ${result.method}`);
    console.log(`expires: ${result.expires}`);
    return;
  }

  printUsage();
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`执行失败: ${error.message}`);
    process.exit(1);
  });
}

export {
  buildCosKey,
  buildCosUrl,
  deleteObject,
  extractCosKey,
  generateSignedUrl,
  getCosClient,
  getSettings,
  objectExists,
  uploadBuffer,
  uploadFile,
};
