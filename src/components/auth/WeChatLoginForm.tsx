"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";

interface QRCodeData {
    qrCodeImage: string;
    scene: string;
    expiresAt: number;
    appName: string;
    appId: string;
}

interface ScanStatus {
    status: 'pending' | 'scanned' | 'confirmed' | 'expired' | 'success';
    message?: string;
    user?: {
        userId: string;
        username: string;
        nickname?: string;
        avatarUrl?: string;
        appName?: string;
    };
}

interface Props {
    appId: string;  // 小程序 ID: 'app1' 或 'app2'
}

export function WeChatLoginForm({ appId }: Props) {
    const router = useRouter();
    const [qrCodeData, setQrCodeData] = useState<QRCodeData | null>(null);
    const [status, setStatus] = useState<ScanStatus>({ status: 'pending' });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [countdown, setCountdown] = useState(300); // 5分钟倒计时

    // 获取二维码
    const fetchQRCode = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            setStatus({ status: 'pending' });

            const response = await fetch(`/api/auth/wechat/qrcode?appId=${appId}`);
            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.error || '获取二维码失败');
            }

            setQrCodeData({
                qrCodeImage: data.qrCodeImage,
                scene: data.scene,
                expiresAt: Date.now() + (data.expiresIn ?? 300) * 1000,
                appName: data.appName,
                appId: data.appId
            });
            setCountdown(data.expiresIn ?? 300);
        } catch (err) {
            setError(err instanceof Error ? err.message : '获取二维码失败');
        } finally {
            setLoading(false);
        }
    }, [appId]);

    // 初始化获取二维码
    useEffect(() => {
        fetchQRCode();
    }, [fetchQRCode]);

    useEffect(() => {
        if (!qrCodeData) return;
        const { scene, expiresAt } = qrCodeData;
        const query = new URLSearchParams({ scene, appId });
        const controller = new AbortController();
        const { signal } = controller;
        let timer: number;
        let tick: number;
        let pending = false;

        function pause() {
            clearTimeout(timer);
            clearInterval(tick);
        }

        function stop() {
            pause();
            document.removeEventListener('visibilitychange', onVisibility);
            controller.abort();
        }

        function expire() {
            stop();
            setStatus({ status: 'expired' });
        }

        function updateRemaining() {
            const seconds = Math.ceil((expiresAt - Date.now()) / 1000);
            if (seconds <= 0) {
                expire();
                return false;
            }
            setCountdown(seconds);
            return true;
        }

        function schedule() {
            if (!signal.aborted && !document.hidden) timer = window.setTimeout(poll, 2000);
        }

        async function poll() {
            if (pending || document.hidden || signal.aborted || !updateRemaining()) return;
            pending = true;
            try {
                const response = await fetch(`/api/auth/wechat/status?${query}`, { signal, cache: 'no-store' });
                const data = await response.json();
                if (signal.aborted || !updateRemaining()) return;
                if (response.status === 410 || data.status === 'expired') return expire();
                if (response.ok && data.status === 'success' && data.user) {
                    stop();
                    setStatus({ status: 'success', user: data.user });
                    router.push('/home');
                    router.refresh();
                    return;
                }
                if (response.ok) setStatus(data);
            } catch {
                // A temporary network failure leaves the current scene available.
            } finally {
                pending = false;
                schedule();
            }
        }

        function onVisibility() {
            pause();
            if (!document.hidden && updateRemaining()) {
                tick = window.setInterval(updateRemaining, 1000);
                void poll();
            }
        }

        document.addEventListener('visibilitychange', onVisibility);
        if (!document.hidden) {
            tick = window.setInterval(updateRemaining, 1000);
            schedule();
        }
        return stop;
    }, [qrCodeData, appId, router]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-8">
                <div className="animate-spin rounded-full h-12 w-12 border-4 border-green-500 border-t-transparent"></div>
                <p className="mt-4 text-sm text-gray-400">正在加载...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center py-8">
                <div className="text-red-400 text-center mb-4">
                    <p className="text-lg">⚠️</p>
                    <p>{error}</p>
                </div>
                <button
                    onClick={fetchQRCode}
                    className="px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg text-white text-sm transition-colors"
                >
                    重新获取
                </button>
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center">
            {/* 小程序名称 */}
            {qrCodeData && (
                <div className="mb-4 text-center">
                    <p className="text-sm text-gray-400">
                        使用「{qrCodeData.appName}」扫码登录
                    </p>
                </div>
            )}

            {/* 二维码区域 */}
            <div className="relative">
                {status.status === 'expired' ? (
                    <div className="w-64 h-64 flex flex-col items-center justify-center bg-gray-800/50 rounded-xl">
                        <p className="text-gray-400 mb-4">二维码已过期</p>
                        <button
                            onClick={fetchQRCode}
                            className="px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg text-white text-sm transition-colors"
                        >
                            刷新二维码
                        </button>
                    </div>
                ) : status.status === 'success' ? (
                    <div className="w-64 p-6 flex flex-col items-center justify-center bg-green-900/20 border border-green-500/30 rounded-xl">
                        <p className="text-green-400 text-center mb-2">✅ 登录成功</p>
                        <p className="text-gray-400 text-sm text-center">
                            正在跳转...
                        </p>
                    </div>
                ) : (
                    <>
                        {/* 显示小程序码图片 */}
                        <div className="w-64 h-64 bg-white rounded-xl overflow-hidden shadow-lg flex items-center justify-center">
                            {qrCodeData?.qrCodeImage ? (
                                <img
                                    src={qrCodeData.qrCodeImage}
                                    alt="小程序码"
                                    className="w-full h-full object-contain"
                                />
                            ) : (
                                <div className="text-gray-400">加载中...</div>
                            )}
                        </div>

                        {/* 状态指示 */}
                        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 bg-gray-900 rounded-full text-xs text-gray-400 whitespace-nowrap">
                            {status.status === 'pending' && `等待扫码 (${Math.floor(countdown / 60)}:${(countdown % 60).toString().padStart(2, '0')})`}
                            {status.status === 'scanned' && '已扫码，请在手机上确认'}
                            {status.status === 'confirmed' && '确认成功，正在登录...'}
                        </div>
                    </>
                )}
            </div>

            {/* 提示文字 */}
            <p className="mt-6 text-sm text-gray-400 text-center">
                打开微信扫一扫
            </p>
            <p className="mt-2 text-xs text-gray-500 text-center">
                请确保已在小程序中登录
            </p>
        </div>
    );
}
