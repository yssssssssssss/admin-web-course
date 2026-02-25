"use client";

import { useEffect, useMemo, useState } from "react";

const NAME_MAX_LENGTH = 50;

type ShareSettingsResponse = {
  data?: {
    name?: string;
  };
  error?: string;
};

export default function ShareSettingsPage() {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/share-settings");
        const result = (await response.json().catch(() => ({}))) as ShareSettingsResponse;

        if (!response.ok) {
          throw new Error(result.error || "加载分享设置失败");
        }

        if (!active) return;
        setName(result.data?.name ?? "");
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "加载分享设置失败");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, []);

  const lengthText = useMemo(() => `${name.length}/${NAME_MAX_LENGTH}`, [name]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/share-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      const result = (await response.json().catch(() => ({}))) as ShareSettingsResponse;
      if (!response.ok) {
        throw new Error(result.error || "保存失败");
      }

      setMessage("保存成功");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="glass-panel shadow-border p-6 space-y-4">
        <div>
          <p className="pill text-xs">Share Settings / 分享设置</p>
          <h1 className="text-2xl font-semibold text-white">分享设置</h1>
          <p className="text-sm text-muted">保存到 spaces.name（按当前登录用户 owner_id 匹配）。</p>
        </div>

        <div className="space-y-2">
          <label htmlFor="share-name" className="text-sm font-medium text-white">
            分享名称
          </label>
          <input
            id="share-name"
            className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
            placeholder="请输入分享名称"
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, NAME_MAX_LENGTH))}
            maxLength={NAME_MAX_LENGTH}
            disabled={loading || saving}
          />
          <p className="text-xs text-muted">{lengthText}</p>
        </div>

        {error ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-100">
            {error}
          </div>
        ) : null}

        {message ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100">
            {message}
          </div>
        ) : null}

        <div>
          <button
            className="btn-primary px-4 py-2 text-sm font-semibold disabled:opacity-60"
            onClick={handleSave}
            disabled={loading || saving}
          >
            {saving ? "保存中..." : "保存"}
          </button>
        </div>
      </section>
    </div>
  );
}
