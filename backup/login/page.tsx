import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getSessionUser } from "@/lib/server-session";

export default async function LoginPage() {
  const session = await getSessionUser();
  if (session) {
    redirect("/course-catalog");
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 login-page">
      <div className="w-full max-w-md space-y-8 glass-panel p-10 shadow-border">
        <div className="space-y-2 text-center">
          <span className="pill mx-auto">Admin Console</span>
          <h1 className="text-3xl font-semibold text-white">学习空间内容后台</h1>
          <p className="text-sm text-muted hidden">使用 users 表中的账号密码登录</p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
