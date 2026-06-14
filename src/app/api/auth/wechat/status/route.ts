import { NextRequest, NextResponse } from 'next/server';
import { checkLoginStatus } from '@/lib/wechat';
import { generateJwt } from '@/lib/jwt';
import { SessionUser, encodeSession, SESSION_COOKIE_NAME } from '@/lib/session';
import { getMiniAppConfig, hasScanLoginApiUrlConflict } from '@/lib/miniapp-config';

export async function GET(request: NextRequest) {
    const scene = request.nextUrl.searchParams.get('scene');
    const appId = request.nextUrl.searchParams.get('appId') || 'app1';

    if (!scene) {
        return NextResponse.json(
            { error: '缺少 scene 参数' },
            { status: 400 }
        );
    }

    // 获取小程序配置
    const config = getMiniAppConfig(appId);
    if (!config) {
        return NextResponse.json(
            { error: `未找到小程序配置: ${appId}` },
            { status: 400 }
        );
    }

    try {
        const allowLegacyFallback = !hasScanLoginApiUrlConflict(appId);

        // 查询登录状态
        const result = await checkLoginStatus(scene, config.scanLoginApiUrl, {
            meta: { miniAppId: appId, wechatAppId: config.appId },
            allowLegacyFallback
        });
        console.log(`[StatusDebug] appId: ${appId}, scene: ${scene}, status: ${result.status}, hasUser: ${!!result.user}`);
        if (result.user) {
            console.log(`[StatusDebug] user:`, JSON.stringify(result.user));
        }

        // 如果用户已确认登录
        if ((result.status === 'confirmed' || result.status === 'success') && result.user) {
            const user = result.user;
            const userAppId = user.appId?.trim();

            if (userAppId && userAppId !== config.appId && userAppId !== appId) {
                return NextResponse.json(
                    { error: '用户所属小程序不匹配' },
                    { status: 403 }
                );
            }

            // 创建 session
            const session: SessionUser = {
                userId: user.userId,
                username: user.username,
                nickname: user.username,
                avatarUrl: user.avatarUrl || '',
                phone: user.phone,
                miniAppId: appId,
                miniAppName: config.name,
                wechatAppId: config.appId,
            };

            // 生成 JWT
            const token = generateJwt(session);

            // 设置 cookies
            const response = NextResponse.json({
                status: 'success',
                user: {
                    userId: user.userId,
                    username: user.username,
                    nickname: user.username,
                    avatarUrl: user.avatarUrl,
                    appId: user.appId,
                    miniAppId: appId,
                    wechatAppId: config.appId,
                    appName: config.name,
                }
            });

            // 设置 JWT cookie
            response.cookies.set('admin_jwt', token, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 60 * 24 * 7, // 7 days
            });

            // 设置 session cookie（兼容旧版）
            response.cookies.set(SESSION_COOKIE_NAME, encodeSession(session), {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 60 * 24 * 7,
            });

            return response;
        }

        // 返回当前状态
        return NextResponse.json({
            status: result.status,
            message: result.message,
        });
    } catch (error) {
        console.error('查询状态失败:', error);
        return NextResponse.json(
            { error: '查询状态失败' },
            { status: 500 }
        );
    }
}
