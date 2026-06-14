import COS from "cos-nodejs-sdk-v5";

type SignedUrlParams = {
  key: string;
  method?: "PUT" | "POST";
  expires?: number;
};

const requiredEnv = () => {
  const {
    TENCENT_SECRET_ID,
    TENCENT_SECRET_KEY,
    TENCENT_COS_BUCKET,
    TENCENT_COS_REGION,
    COS_BUCKET,
    COS_REGION,
  } = process.env;

  const bucket = TENCENT_COS_BUCKET || COS_BUCKET;
  const region = TENCENT_COS_REGION || COS_REGION;

  if (!TENCENT_SECRET_ID || !TENCENT_SECRET_KEY || !bucket || !region) {
    throw new Error(
      "COS 环境变量未配置完整，需要 TENCENT_SECRET_ID/TENCENT_SECRET_KEY/(TENCENT_COS_BUCKET 或 COS_BUCKET)/(TENCENT_COS_REGION 或 COS_REGION)",
    );
  }
  return { TENCENT_SECRET_ID, TENCENT_SECRET_KEY, bucket, region };
};

export const getCosClient = () => {
  const { TENCENT_SECRET_ID, TENCENT_SECRET_KEY } = requiredEnv();
  return new COS({
    SecretId: TENCENT_SECRET_ID,
    SecretKey: TENCENT_SECRET_KEY,
  });
};

export const getCosConfig = () => requiredEnv();

export const generateSignedUploadUrl = async ({ key, expires = 600, method = "PUT" }: SignedUrlParams) => {
  const { bucket, region } = requiredEnv();
  const cos = getCosClient();

  return new Promise<string>((resolve, reject) => {
    cos.getObjectUrl(
      {
        Bucket: bucket,
        Region: region,
        Key: key,
        Sign: true,
        Expires: expires,
        Method: method,
      },
      (err, data) => {
        if (err || !data?.Url) {
          reject(err || new Error("Failed to generate COS signed URL"));
          return;
        }
        resolve(data.Url);
      },
    );
  });
};

export const buildCosKey = (folder: string, filename: string) => {
  const cleanFolder = folder.replace(/^\/+|\/+$/g, "");
  const safeName = filename.replace(/\s+/g, "-");
  return `${cleanFolder}/${Date.now()}-${safeName}`;
};
