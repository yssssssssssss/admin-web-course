import { NextRequest, NextResponse } from 'next/server';
import { checkLoginStatus } from '@/lib/wechat';
import { generateJwt } from '@/lib/jwt';
import { SessionUser, encodeSession, SESSION_COOKIE_NAME } from '@/lib/session';
import { getMiniAppConfig, hasScanLoginApiUrlConflict } from '@/lib/miniapp-config';
import { getSupabaseServiceClient } from '@/lib/supabase';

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
        // 如果用户已确认登录
        if ((result.status === 'confirmed' || result.status === 'success') && result.user) {
            const { data: storedUser, error } = await getSupabaseServiceClient()
                .from('users')
                .select('user_id, user_name, app_id, avatar_url, phone')
                .eq('user_id', result.user.userId)
                .maybeSingle();

            if (error) {
                return NextResponse.json({ error: '查询用户所属小程序失败' }, { status: 500 });
            }

            const userAppId = result.user.appId?.trim();
            if (!storedUser || storedUser.app_id !== config.appId ||
                (userAppId && userAppId !== config.appId && userAppId !== appId)) {
                return NextResponse.json(
                    { error: '用户所属小程序不匹配' },
                    { status: 403 }
                );
            }

            const user = {
                userId: storedUser.user_id,
                username: storedUser.user_name,
                avatarUrl: storedUser.avatar_url || '',
                phone: storedUser.phone || '',
                appId: storedUser.app_id,
            };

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
