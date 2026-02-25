import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server-session";
import { buildCosKey, getCosClient, getCosConfig } from "@/lib/cos";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const folder = (formData.get("folder") as string) || "uploads";

    if (!file) {
      return NextResponse.json({ error: "缺少文件" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const key = buildCosKey(folder, file.name);

    const cos = getCosClient();
    const { bucket, region } = getCosConfig();

    await new Promise<void>((resolve, reject) => {
      cos.putObject(
        {
          Bucket: bucket,
          Region: region,
          Key: key,
          Body: buffer,
          ContentLength: buffer.length,
          ContentType: file.type || "application/octet-stream",
          Headers: { "x-cos-acl": "public-read" },
        },
        (err) => {
          if (err) return reject(err);
          resolve();
        },
      );
    });

    const url = encodeURI(`https://${bucket}.cos.${region}.myqcloud.com/${key}`);
    return NextResponse.json({ url, key });
  } catch (error) {
    console.error("[COS UPLOAD] error", error);
    return NextResponse.json({ error: "上传失败" }, { status: 500 });
  }
}
