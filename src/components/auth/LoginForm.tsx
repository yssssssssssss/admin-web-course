"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { WeChatLoginForm } from "./WeChatLoginForm";

interface MiniAppInfo {
  id: string;
  name: string;
}

interface LoginFormProps {
  miniApps: MiniAppInfo[];
}

export function LoginForm({ miniApps }: LoginFormProps) {
  const router = useRouter();
  // 默认不预选小程序，避免进入页面立即渲染二维码
  const [activeTab, setActiveTab] = useState<string>(miniApps.length === 0 ? 'password' : '');
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [choices, setChoices] = useState<MiniAppInfo[]>([]);
  const [selectedApp, setSelectedApp] = useState<MiniAppInfo | null>(null);

  const editCredentials = () => {
    setChoices([]);
    setSelectedApp(null);
    setError("");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password, ...(selectedApp && { appId: selectedApp.id }) }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "登录失败");
      }
      if (data.requiresAppSelection) {
        setChoices(data.choices);
        setSelectedApp(null);
        return;
      }
      router.push("/home");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 登录方式切换标签 */}
      <div className="space-y-3">
        {miniApps.length > 0 && (
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-muted">小程序登录</label>
            <select
              disabled={loading}
              value={miniApps.some((app) => app.id === activeTab) ? activeTab : ""}
              onChange={(event) => { editCredentials(); setActiveTab(event.target.value); }}
              className="w-full rounded-xl border border-gray-700 bg-gray-800/50 px-4 py-3 text-sm text-white focus:border-green-500 focus:outline-none"
            >
              <option value="">请选择小程序</option>
              {miniApps.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <button
          type="button"
          disabled={loading}
          onClick={() => setActiveTab('password')}
          className={`w-full rounded-xl py-3 px-4 text-sm font-medium transition-all duration-200 ${activeTab === 'password'
            ? 'bg-blue-600 text-white shadow-lg'
            : 'bg-gray-800/50 text-gray-300 hover:text-white hover:bg-gray-700/50 border border-gray-700'
            }`}
        >
          <span className="flex items-center justify-center gap-1 sm:gap-2">
            <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span className="truncate">密码</span>
          </span>
        </button>
      </div>

      {/* 登录内容区域 */}
      {miniApps.map(app => (
        activeTab === app.id && <WeChatLoginForm key={app.id} appId={app.id} />
      ))}
      {!activeTab && miniApps.length > 0 && (
        <div className="rounded-2xl border border-dashed border-gray-700 bg-gray-800/30 px-6 py-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-700/60 text-xl">
            📱
          </div>
          <p className="text-sm font-medium text-white">请先选择要登录的小程序</p>
          <p className="mt-2 text-xs text-gray-400">选中上方小程序名称后，再生成对应的小程序码</p>
        </div>
      )}
      {activeTab === 'password' && (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-muted">
              用户名
            </label>
            <input
              type="text"
              value={username}
              disabled={loading || choices.length > 0}
              autoComplete="username"
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-xl px-4 py-3 shadow-border bg-gray-800/50 border border-gray-700 text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
              placeholder="请输入用户名"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-muted">
              密码
            </label>
            <input
              type="password"
              value={password}
              disabled={loading || choices.length > 0}
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl px-4 py-3 shadow-border bg-gray-800/50 border border-gray-700 text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
              placeholder="••••••••"
            />
          </div>
          {choices.length > 0 && (
            <fieldset disabled={loading} className="space-y-2">
              <legend className="mb-2 text-sm font-semibold text-white">请选择要登录的小程序</legend>
              {choices.map(app => (
                <label key={app.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-700 bg-gray-800/50 px-4 py-3 text-sm text-white">
                  <input type="radio" name="passwordLoginApp" required checked={selectedApp?.id === app.id}
                    onChange={() => { setSelectedApp(app); setError(""); }} />
                  <span>{app.name}{choices.some(other => other.id !== app.id && other.name === app.name) && `（${app.id}）`}</span>
                </label>
              ))}
              <button type="button" onClick={editCredentials} className="text-sm text-blue-300 hover:underline">返回修改账号或密码</button>
            </fieldset>
          )}
          {error && (
            <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200 shadow-border">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="w-full btn-primary py-3 text-sm uppercase tracking-wide disabled:opacity-60"
            disabled={loading || (choices.length > 0 && !selectedApp)}
          >
            {loading ? "登录中..." : choices.length > 0 ? "登录所选小程序" : "登录后台"}
          </button>
        </form>
      )}
    </div>
  );
}
