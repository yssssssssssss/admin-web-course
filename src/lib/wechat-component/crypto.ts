import crypto from 'crypto';
import { XMLParser } from 'fast-xml-parser';
import type { WechatComponentConfig } from './config';

const xmlParser = new XMLParser({
  ignoreAttributes: true,
  parseTagValue: false,
  trimValues: true,
});

export function verifyWechatSignature({
  token,
  timestamp,
  nonce,
  signature,
}: {
  token: string;
  timestamp: string;
  nonce: string;
  signature: string;
}) {
  if (!token || !timestamp || !nonce || !signature) return false;
  const expected = crypto
    .createHash('sha1')
    .update([token, timestamp, nonce].sort().join(''))
    .digest('hex');
  return expected === signature;
}

export function verifyWechatEncryptedSignature({
  token,
  timestamp,
  nonce,
  encrypted,
  msgSignature,
}: {
  token: string;
  timestamp: string;
  nonce: string;
  encrypted: string;
  msgSignature: string;
}) {
  if (!token || !timestamp || !nonce || !encrypted || !msgSignature) return false;
  const expected = crypto
    .createHash('sha1')
    .update([token, timestamp, nonce, encrypted].sort().join(''))
    .digest('hex');
  return expected === msgSignature;
}

function removePkcs7Padding(buffer: Buffer) {
  const pad = buffer[buffer.length - 1];
  if (pad < 1 || pad > 32) return buffer;
  return buffer.subarray(0, buffer.length - pad);
}

export function decryptWechatComponentMessage(
  encrypted: string,
  config: Pick<WechatComponentConfig, 'appId' | 'encodingAesKey'>,
) {
  const aesKey = Buffer.from(`${config.encodingAesKey}=`, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-cbc', aesKey, aesKey.subarray(0, 16));
  decipher.setAutoPadding(false);

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64')),
    decipher.final(),
  ]);
  const plain = removePkcs7Padding(decrypted);
  const messageLength = plain.readUInt32BE(16);
  const xml = plain.subarray(20, 20 + messageLength).toString('utf8');
  const appId = plain.subarray(20 + messageLength).toString('utf8');

  if (appId !== config.appId) {
    throw new Error('微信回调 AppID 与当前第三方平台 AppID 不匹配');
  }

  return xml;
}

export function parseWechatXml(xml: string): Record<string, string> {
  const parsed = xmlParser.parse(xml);
  const data = parsed?.xml || {};
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(data)) {
    if (typeof value === 'string') result[key] = value;
    else if (typeof value === 'number') result[key] = String(value);
  }

  return result;
}
