"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

interface QRCodeData {
    qrCodeImage: string;
    scene: string;
    expiresAt: number;
    appName: string;
}

type ScanStatus = 'pending' | 'scanned' | 'confirmed' | 'expired' | 'success';

export function WeChatLoginForm({ appId }: { appId: string }) {
    const [attempt, setAttempt] = useState(0);
    return <ScanAttempt key={`${appId}-${attempt}`} appId={appId} refresh={() => setAttempt(value => value + 1)} />;
}

function ScanAttempt({ appId, refresh }: { appId: string; refresh: () => void }) {
    const router = useRouter();
    const [qrCodeData, setQrCodeData] = useState<QRCodeData | null>(null);
    const [status, setStatus] = useState<ScanStatus>('pending');
    const [error, setError] = useState<string | null>(null);
    const [countdown, setCountdown] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function load() {
            try {
                const query = new URLSearchParams({ appId });
                const response = await fetch(`/api/auth/wechat/qrcode?${query}`, { signal, cache: 'no-store' });
                const data = await response.json();
                if (signal.aborted) return;
                if (!response.ok || !data.success || !data.scene || !data.qrCodeImage) {
                    throw new Error(data.error || '获取二维码失败');
                }
                const ttl = Number(data.expiresIn ?? 300);
                if (!Number.isFinite(ttl) || ttl <= 0) throw new Error('二维码已过期，请重新获取');
                setQrCodeData({
                    qrCodeImage: data.qrCodeImage,
                    scene: data.scene,
                    expiresAt: Date.now() + ttl * 1000,
                    appName: data.appName,
                });
                setCountdown(Math.ceil(ttl));
            } catch (err) {
                if (!signal.aborted) setError(err instanceof Error ? err.message : '获取二维码失败');
            }
        }
        void load();
        return () => controller.abort();
    }, [appId]);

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
            setStatus('expired');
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
                if ([400, 401, 403].includes(response.status)) {
                    stop();
                    setError(data.error || '扫码登录失败，请重新获取二维码');
                    return;
                }
                if (response.ok && data.status === 'success' && data.user) {
                    stop();
                    setStatus('success');
                    router.push('/home');
                    router.refresh();
                    return;
                }
                if (response.ok && ['pending', 'scanned', 'confirmed'].includes(data.status)) {
                    setStatus(data.status);
                }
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

    if (!qrCodeData && !error) {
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
                    onClick={refresh}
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
                {status === 'expired' ? (
                    <div className="w-64 h-64 flex flex-col items-center justify-center bg-gray-800/50 rounded-xl">
                        <p className="text-gray-400 mb-4">二维码已过期</p>
                        <button
                            onClick={refresh}
                            className="px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg text-white text-sm transition-colors"
                        >
                            刷新二维码
                        </button>
                    </div>
                ) : status === 'success' ? (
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
                                <Image
                                    width={256} height={256} unoptimized loading="eager"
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
                            {status === 'pending' && `等待扫码 (${Math.floor(countdown / 60)}:${(countdown % 60).toString().padStart(2, '0')})`}
                            {status === 'scanned' && '已扫码，请在手机上确认'}
                            {status === 'confirmed' && '确认成功，正在登录...'}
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
