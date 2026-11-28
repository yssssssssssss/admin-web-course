"use client";

import { QrCode } from "lucide-react";

export function WechatWebLoginButton() {
  return (
    <a
      href="/api/auth/wechat-web/start"
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600/15 px-4 py-3 text-sm font-medium text-emerald-100 transition-colors hover:border-emerald-400 hover:bg-emerald-600/25"
    >
      <QrCode className="h-5 w-5" aria-hidden="true" />
      <span>微信扫码登录</span>
    </a>
  );
}

