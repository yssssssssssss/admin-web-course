import { NextRequest, NextResponse } from 'next/server';
import { createLoginScene, generateMiniProgramQRCodeVerbose, isWeChatConfigured } from '@/lib/wechat';
import { getMiniAppConfig, hasScanLoginApiUrlConflict } from '@/lib/miniapp-config';

export async function GET(request: NextRequest) {
    // 获取小程序 ID 参数
    const appId = request.nextUrl.searchParams.get('appId') || 'app1';

    // 获取小程序配置
    const config = getMiniAppConfig(appId);
    if (!config) {
        return NextResponse.json(
            { error: `未找到小程序配置: ${appId}` },
            { status: 400 }
        );
    }

    // 检查配置
    if (!isWeChatConfigured(config)) {
        return NextResponse.json(
            { error: `小程序 ${config.name} 未配置完整，请联系管理员` },
            { status: 500 }
        );
    }

    try {
        const allowLegacyFallback = !hasScanLoginApiUrlConflict(appId);

        // 1. 创建登录场景
        const sceneResult = await createLoginScene(config.scanLoginApiUrl, {
            meta: { miniAppId: appId, wechatAppId: config.appId },
            allowLegacyFallback
        });
        if (!sceneResult.success) {
            return NextResponse.json(
                { error: sceneResult.error || '创建登录场景失败' },
                { status: 500 }
            );
        }

        const { scene, expiresIn } = sceneResult;

        // 2. 生成小程序码
        const qrCodeResult = await generateMiniProgramQRCodeVerbose(scene, config);
        if (!qrCodeResult.success) {
            return NextResponse.json(
                { error: qrCodeResult.error || '生成小程序码失败' },
                { status: 500 }
            );
        }

        // 3. 返回 base64 编码的图片
        const base64Image = `data:image/png;base64,${qrCodeResult.buffer!.toString('base64')}`;

        return NextResponse.json({
            success: true,
            qrCodeImage: base64Image,
            scene,
            expiresIn,
            appName: config.name, // 返回小程序名称
            appId: config.appId    // 返回小程序 APPID
        });
    } catch (error) {
        console.error('生成二维码失败:', error);
        return NextResponse.json(
            { error: '生成二维码失败' },
            { status: 500 }
        );
    }
}
