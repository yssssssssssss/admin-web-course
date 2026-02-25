"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { WeChatLoginForm } from "./WeChatLoginForm";

type LoginTab = 'wechat-app1' | 'wechat-app2' | 'password';

export function LoginForm() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<LoginTab>('wechat-app1'); // 默认显示小程序1登录
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "登录失败");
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
      <div className="flex flex-col sm:flex-row rounded-xl bg-gray-800/50 p-1 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('wechat-app1')}
          className={`flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-all duration-200 ${activeTab === 'wechat-app1'
              ? 'bg-green-600 text-white shadow-lg'
              : 'text-gray-400 hover:text-white'
            }`}
        >
          <span className="flex items-center justify-center gap-2">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM12.503 16.752a8.137 8.137 0 0 1-2.953-.544.59.59 0 0 0-.163-.024.59.59 0 0 0-.292.08l-1.618.944c-.048.026-.097.047-.15.047-.145 0-.26-.117-.26-.263 0-.068.027-.133.051-.196l.264-.792a.77.77 0 0 0 .048-.26.59.59 0 0 0-.235-.472C5.624 14.088 4.5 12.348 4.5 10.378c0-3.246 3.294-5.879 7.36-5.879s7.36 2.633 7.36 5.879c0 3.245-3.293 5.878-7.36 5.878z" />
            </svg>
            <span className="hidden sm:inline">可为</span>
            <span className="sm:hidden">小程序1</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('wechat-app2')}
          className={`flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-all duration-200 ${activeTab === 'wechat-app2'
              ? 'bg-purple-600 text-white shadow-lg'
              : 'text-gray-400 hover:text-white'
            }`}
        >
          <span className="flex items-center justify-center gap-2">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM12.503 16.752a8.137 8.137 0 0 1-2.953-.544.59.59 0 0 0-.163-.024.59.59 0 0 0-.292.08l-1.618.944c-.048.026-.097.047-.15.047-.145 0-.26-.117-.26-.263 0-.068.027-.133.051-.196l.264-.792a.77.77 0 0 0 .048-.26.59.59 0 0 0-.235-.472C5.624 14.088 4.5 12.348 4.5 10.378c0-3.246 3.294-5.879 7.36-5.879s7.36 2.633 7.36 5.879c0 3.245-3.293 5.878-7.36 5.878z" />
            </svg>
            <span className="hidden sm:inline">不晚时尚</span>
            <span className="sm:hidden">小程序2</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('password')}
          className={`flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-all duration-200 ${activeTab === 'password'
              ? 'bg-blue-600 text-white shadow-lg'
              : 'text-gray-400 hover:text-white'
            }`}
        >
          <span className="flex items-center justify-center gap-2">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span className="hidden sm:inline">密码登录</span>
            <span className="sm:hidden">密码</span>
          </span>
        </button>
      </div>

      {/* 登录内容区域 */}
      {activeTab === 'wechat-app1' && <WeChatLoginForm appId="app1" />}
      {activeTab === 'wechat-app2' && <WeChatLoginForm appId="app2" />}
      {activeTab === 'password' && (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-muted">
              用户名
            </label>
            <input
              type="text"
              value={username}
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
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl px-4 py-3 shadow-border bg-gray-800/50 border border-gray-700 text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
              placeholder="••••••••"
            />
          </div>
          {error && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200 shadow-border">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="w-full btn-primary py-3 text-sm uppercase tracking-wide disabled:opacity-60"
            disabled={loading}
          >
            {loading ? "登录中..." : "登录后台"}
          </button>
        </form>
      )}
    </div>
  );
}
