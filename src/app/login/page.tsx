import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getSessionUser } from "@/lib/server-session";
import { getAvailableMiniApps } from "@/lib/miniapp-config";

const loginErrorMessages: Record<string, string> = {
  wechat_web_config: "微信网页登录配置未完成，请联系管理员",
  wechat_web_missing_code: "微信授权回调缺少 code，请重新扫码",
  wechat_web_state: "微信登录状态校验失败，请重新扫码",
  wechat_web_no_unionid: "微信未返回 UnionID，无法匹配后台用户",
  wechat_web_query_failed: "查询微信绑定用户失败，请稍后重试",
  wechat_web_unbound: "当前微信未绑定后台用户，请联系管理员",
  wechat_web_duplicate_user: "微信绑定关系异常，请联系管理员处理",
  wechat_web_failed: "微信登录失败，请重新扫码",
};

interface LoginPageProps {
  searchParams?: Promise<{
    error?: string;
    trace?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await getSessionUser();
  if (session) {
    redirect("/home");
  }

  const params = await searchParams;
  const authError = params?.error ? loginErrorMessages[params.error] : "";
  const traceId = params?.trace || "";

  // 获取所有已配置的小程序
  const miniApps = getAvailableMiniApps().map(app => ({
    id: app.id,
    name: app.name
  }));

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md space-y-8 glass-panel p-10 shadow-border">
        <div className="space-y-2 text-center">
          <span className="pill mx-auto">Admin Console</span>
          <h1 className="text-3xl font-semibold text-white">可为AI管理后台</h1>
          <p className="text-sm text-muted">使用 users 表中的账号密码登录</p>
        </div>
        {authError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200 shadow-border">
            <p>{authError}</p>
            {traceId && <p className="mt-1 text-xs text-red-200/80">追踪号：{traceId}</p>}
          </div>
        )}
        <LoginForm miniApps={miniApps} />
      </div>
    </div>
  );
}
