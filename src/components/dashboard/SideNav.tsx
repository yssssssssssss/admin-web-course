"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, 
  Film, 
  Users, 
  FileText, 
  Shield, 
  Share2,
  QrCode,
  ChartNoAxesCombined,
  Settings, 
  ChevronRight 
} from "lucide-react";

type NavItem = {
  label: string;
  href: string;
  description?: string;
  icon: React.ElementType;
};

const primaryNav: NavItem[] = [
  { label: "官网", href: "/home", description: "参数配置与实时预览", icon: LayoutDashboard },
  { label: "课程", href: "/course-catalog", description: "章节与视频管理", icon: Film },
  { label: "学习进度", href: "/learning-progress", description: "学生观看情况", icon: ChartNoAxesCombined },
  { label: "用户授权", href: "/course-authorization", description: "课程授权管理", icon: Shield },
  { label: "小程序授权", href: "/wechat-authorizations", description: "客户扫码授权", icon: QrCode },
  { label: "圈子活动", href: "/community", description: "活动配置与预览", icon: Users },
  { label: "案例", href: "/cases", description: "案例列表与操作", icon: FileText },
  { label: "分享设置", href: "/share-settings", description: "空间名称配置", icon: Share2 },
];

const footerNav: NavItem[] = [
  { label: "配置", href: "/settings", description: "全局设置", icon: Settings }
];

function NavLink({ item, isActive }: { item: NavItem; isActive: boolean }) {
  const Icon = item.icon;
  
  return (
    <Link
      href={item.href}
      aria-current={isActive ? "page" : undefined}
      className={[
        "group flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm transition-all duration-200",
        isActive
          ? "bg-primary/10 text-primary shadow-[0_0_20px_rgba(59,130,246,0.15)]"
          : "text-muted hover:bg-white/5 hover:text-white",
      ].join(" ")}
    >
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-lg transition-colors ${isActive ? "bg-primary text-white shadow-md" : "bg-white/5 text-muted-foreground group-hover:bg-white/10 group-hover:text-white"}`}>
          <Icon size={18} />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className={isActive ? "font-bold" : "font-medium"}>{item.label}</span>
          {item.description ? (
            <span className={`text-[10px] ${isActive ? "text-primary/70" : "text-muted/60 group-hover:text-muted"}`}>
              {item.description}
            </span>
          ) : null}
        </div>
      </div>
      {isActive && (
        <ChevronRight size={14} className="text-primary opacity-50" />
      )}
    </Link>
  );
}

export function DashboardSideNav({
  userName,
  canAccessUserBonus = false,
  canAccessWechatAuthorizations = false,
}: {
  userName?: string;
  canAccessUserBonus?: boolean;
  canAccessWechatAuthorizations?: boolean;
}) {
  const pathname = usePathname();
  const visiblePrimaryNav = [
    ...primaryNav.filter((item) => item.href !== "/wechat-authorizations" || canAccessWechatAuthorizations),
    ...(canAccessUserBonus
      ? [{ label: "用户加分", href: "/user-bonus", description: "检索并调整用户积分", icon: Users }]
      : []),
  ];

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className="glass-panel w-full rounded-2xl px-4 pb-4 pt-4 lg:w-[250px] h-full flex flex-col">
      <div className="space-y-4 border-b border-white/5 pb-4">
        <span className="pill text-[10px] bg-primary/10 text-primary border-primary/20">内容后台</span>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-medium text-muted uppercase tracking-wider">Workspace</p>
            <p className="text-lg font-bold text-white tracking-tight">控制面板</p>
          </div>
          {userName && (
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-primary-strong flex items-center justify-center text-xs font-bold text-white shadow-lg">
              {userName[0]}
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 flex-1">
        {visiblePrimaryNav.map((item) => (
          <NavLink 
            key={item.href} 
            item={item} 
            isActive={isActive(item.href)}
          />
        ))}
      </div>

      <div className="pt-4 border-t border-white/5">
        {footerNav.map((item) => (
          <NavLink key={item.href} item={item} isActive={isActive(item.href)} />
        ))}
      </div>
    </nav>
  );
}

export default DashboardSideNav;
