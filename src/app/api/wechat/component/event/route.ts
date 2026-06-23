import { NextRequest, NextResponse } from 'next/server';
import { assertWechatComponentConfig } from '@/lib/wechat-component/config';
import {
  decryptWechatComponentMessage,
  parseWechatXml,
  verifyWechatEncryptedSignature,
  verifyWechatSignature,
} from '@/lib/wechat-component/crypto';
import { exchangeAuthorizationCode } from '@/lib/wechat-component/api';
import {
  markAuthorizerUnauthorized,
  saveAuthorizationEvent,
  saveAuthorizationExchangeStatus,
  saveVerifyTicket,
} from '@/lib/wechat-component/store';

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
    const infoType = message.InfoType || '';

    if (infoType === 'component_verify_ticket') {
      await saveVerifyTicket(message.ComponentVerifyTicket || '', infoType);
    } else if (infoType === 'authorized' || infoType === 'updateauthorized') {
      await saveAuthorizationEvent(infoType, message.AuthorizerAppid);
      if (message.AuthorizationCode) {
        try {
          const result = await exchangeAuthorizationCode(message.AuthorizationCode);
          await saveAuthorizationExchangeStatus({
            authorizerAppId: result.authorizerAppId,
            infoType,
            hasAuthorizationCode: true,
            hasRefreshToken: result.hasRefreshToken,
          });
        } catch (error) {
          await saveAuthorizationExchangeStatus({
            authorizerAppId: message.AuthorizerAppid,
            infoType,
            hasAuthorizationCode: true,
            error: error instanceof Error ? error.message : '换取授权信息失败',
          });
          throw error;
        }
      } else {
        await saveAuthorizationExchangeStatus({
          authorizerAppId: message.AuthorizerAppid,
          infoType,
          hasAuthorizationCode: false,
        });
      }
    } else if (infoType === 'unauthorized') {
      await saveAuthorizationEvent(infoType, message.AuthorizerAppid);
      await markAuthorizerUnauthorized(message.AuthorizerAppid);
    } else {
      await saveAuthorizationEvent(infoType, message.AuthorizerAppid);
    }

    return new NextResponse('success');
  } catch (error) {
    console.error('[wechat-component] event failed:', error);
    return new NextResponse('failed', { status: 500 });
  }
}
