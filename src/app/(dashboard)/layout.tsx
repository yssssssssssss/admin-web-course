import { dashboardIdentity } from '@/lib/session';
import { DashboardSession } from '@/components/dashboard/DashboardSession';
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import DashboardSideNav from "@/components/dashboard/SideNav";
import TopBar from "@/components/dashboard/TopBar";
import { getSessionUser } from "@/lib/server-session";
import { canAccessUserBonus, canAccessWechatAuthorizations } from "@/lib/feature-access";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSessionUser();
  if (!session) {
    redirect("/login");
  }

  const identity = dashboardIdentity(session);
  const userName = session.nickname || session.username || "Admin";
  const userAvatar = session.avatarUrl;
  const canShowUserBonus = canAccessUserBonus(session);
  const canShowWechatAuthorizations = canAccessWechatAuthorizations(session);

  return (
    <DashboardSession identity={identity} key={JSON.stringify(identity)}>
      <div className="relative min-h-screen">
        <div className="app-shell__glow" />
        <div className="app-shell__grid" />

        <TopBar userName={userName} userAvatar={userAvatar} />

        <div
          className="relative z-10 mx-auto flex w-full max-w-7xl gap-6 px-4 pb-8 md:px-6 lg:px-8"
          style={{
            paddingTop: 'calc(var(--topbar-height) + 0.5rem)'
          }}
        >
          <aside
            className="hidden lg:block sticky w-[250px] shrink-0"
            style={{
              top: 'calc(var(--topbar-height) + 0.5rem)',
              height: 'calc(100vh - var(--topbar-height) - 1rem)'
            }}
          >
            <DashboardSideNav
              userName={userName}
              canAccessUserBonus={canShowUserBonus}
              canAccessWechatAuthorizations={canShowWechatAuthorizations}
            />
          </aside>
          <main className="min-w-0 flex-1 shadow-border space-y-4 p-5">
            {children}
          </main>
        </div>
      </div>
    </DashboardSession>
  );
}
