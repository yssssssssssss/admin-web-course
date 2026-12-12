"use client";

import { LazyImage } from "@/components/LazyImage";
import Image from "next/image";

interface TopBarProps {
  userName: string;
  userAvatar?: string;
}

export function TopBar({ userName, userAvatar }: TopBarProps) {
  return (
    <header 
      className="fixed left-0 right-0 top-0 z-50 glass-panel"
      style={{
        height: 'var(--topbar-height)',
        borderRadius: 0,
        borderLeft: 'none',
        borderRight: 'none',
        borderTop: 'none',
      }}
    >
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 md:px-6 lg:px-8">
        {/* Left side - Logo/Brand */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Image src="/KEWAY.png" alt="KEWAY Logo" width={411} height={225}
              className="h-14 w-auto object-contain" unoptimized loading="eager" />
          </div>
        </div>

        {/* Right side - User info and logout */}
        <div className="flex items-center gap-3">
          <div className="glass-card flex items-center gap-3 px-4 py-2 text-xs">
            <div className="flex items-center gap-2">
              {userAvatar ? (
                <LazyImage src={userAvatar} alt={userName} width={24} height={24}
                  className="h-6 w-6 rounded-full" errorPlaceholder={userName[0]?.toUpperCase()} preload />
              ) : (
                <div className="h-6 w-6 rounded-full bg-gradient-to-br from-primary to-primary-strong flex items-center justify-center">
                  <span className="text-[10px] font-bold text-white">
                    {userName[0]?.toUpperCase()}
                  </span>
                </div>
              )}
              <div className="h-2 w-2 rounded-full bg-success animate-pulse" />
              <span className="text-muted font-medium hidden sm:inline">{userName}</span>
            </div>
            <div className="h-3 w-[1px] bg-white/10" />
            <form action="/api/auth/logout" method="post">
              <button 
                type="submit"
                className="text-muted hover:text-white transition-colors font-medium"
              >
                退出
              </button>
            </form>
          </div>
        </div>
      </div>
    </header>
  );
}

export default TopBar;