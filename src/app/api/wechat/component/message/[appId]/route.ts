import { NextRequest, NextResponse } from 'next/server';
import { assertWechatComponentConfig } from '@/lib/wechat-component/config';
import {
  decryptWechatComponentMessage,
  parseWechatXml,
  verifyWechatEncryptedSignature,
  verifyWechatSignature,
} from '@/lib/wechat-component/crypto';
import { saveAuthorizationEvent } from '@/lib/wechat-component/store';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const config = assertWechatComponentConfig();
  const search = request.nextUrl.searchParams;
  const timestamp = search.get('timestamp') || '';
  const nonce = search.get('nonce') || '';
  const signature = search.get('signature') || '';
  const echostr = search.get('echostr') || '';

  if (!verifyWechatSignature({ token: config.token, timestamp, nonce, signature })) {
    return new NextResponse('invalid signature', { status: 403 });
  }

  return new NextResponse(echostr);
}

export async function POST(request: NextRequest) {
  const config = assertWechatComponentConfig();
  const search = request.nextUrl.searchParams;
  const timestamp = search.get('timestamp') || '';
  const nonce = search.get('nonce') || '';
  const msgSignature = search.get('msg_signature') || '';
  const rawBody = await request.text();

  try {
    const outer = parseWechatXml(rawBody);
    const encrypted = outer.Encrypt || '';
    if (encrypted && msgSignature) {
      if (!verifyWechatEncryptedSignature({
        token: config.token,
        timestamp,
        nonce,
        encrypted,
        msgSignature,
      })) {
        return new NextResponse('invalid signature', { status: 403 });
      }

      const decryptedXml = decryptWechatComponentMessage(encrypted, config);
      const message = parseWechatXml(decryptedXml);
      await saveAuthorizationEvent(message.MsgType || message.Event || 'message', message.ToUserName);
    }

    return new NextResponse('success');
  } catch (error) {
    console.error('[wechat-component] message failed:', error);
    return new NextResponse('failed', { status: 500 });
  }
}
