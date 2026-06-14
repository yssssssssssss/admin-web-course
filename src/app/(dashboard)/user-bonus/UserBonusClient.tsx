"use client";

import { FormEvent, useMemo, useState } from "react";

type UserBonusRow = {
  user_id: string;
  user_name: string | null;
  phone: string | null;
  app_id: string | null;
  role: string | null;
  user_score: number | null;
  img_score: number | null;
};

type EditableRow = UserBonusRow & {
  roleInput: string;
  userScoreInput: string;
  imgScoreInput: string;
  saving: boolean;
  rowError: string | null;
  rowMessage: string | null;
};

type SearchResponse = UserBonusRow[] | { error?: string };
type UpdateResponse = {
  data?: UserBonusRow;
  error?: string;
};

function toEditableRow(row: UserBonusRow): EditableRow {
  return {
    ...row,
    roleInput: row.role ?? "",
    userScoreInput: row.user_score?.toString() ?? "0",
    imgScoreInput: row.img_score?.toString() ?? "0",
    saving: false,
    rowError: null,
    rowMessage: null,
  };
}

export default function UserBonusClient() {
  const [keyword, setKeyword] = useState("");
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedKeyword = keyword.trim();
  const hasRows = rows.length > 0;

  const resultSummary = useMemo(() => {
    if (!searched) return "支持按用户名或手机号模糊搜索。";
    if (loading) return "正在搜索...";
    if (hasRows) return `共找到 ${rows.length} 条用户记录。`;
    return "没有找到匹配记录。";
  }, [hasRows, loading, rows.length, searched]);

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearched(true);
    setError(null);

    if (!trimmedKeyword) {
      setRows([]);
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`/api/user-bonus/search?keyword=${encodeURIComponent(trimmedKeyword)}`);
      const result = (await response.json().catch(() => null)) as SearchResponse | null;

      if (!response.ok) {
        const message = result && !Array.isArray(result) ? result.error : undefined;
        throw new Error(message || "搜索失败");
      }

      const data = Array.isArray(result) ? result : [];
      setRows(data.map(toEditableRow));
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : "搜索失败");
    } finally {
      setLoading(false);
    }
  };

  const updateRowField = (userId: string, field: "roleInput" | "userScoreInput" | "imgScoreInput", value: string) => {
    setRows((currentRows) =>
      currentRows.map((row) =>
        row.user_id === userId
          ? {
              ...row,
              [field]: value,
              rowError: null,
              rowMessage: null,
            }
          : row,
      ),
    );
  };

  const handleSave = async (userId: string) => {
    const targetRow = rows.find((row) => row.user_id === userId);
    if (!targetRow) return;

    setRows((currentRows) =>
      currentRows.map((row) =>
        row.user_id === userId
          ? {
              ...row,
              saving: true,
              rowError: null,
              rowMessage: null,
            }
          : row,
      ),
    );

    try {
      const response = await fetch(`/api/user-bonus/${userId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_score: targetRow.userScoreInput,
          img_score: targetRow.imgScoreInput,
          role: targetRow.roleInput,
        }),
      });

      const result = (await response.json().catch(() => null)) as UpdateResponse | null;
      if (!response.ok || !result?.data) {
        throw new Error(result?.error || "保存失败");
      }

      setRows((currentRows) =>
        currentRows.map((row) =>
          row.user_id === userId
            ? {
                ...toEditableRow(result.data as UserBonusRow),
                rowMessage: "保存成功",
              }
            : row,
        ),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "保存失败";
      setRows((currentRows) =>
        currentRows.map((row) =>
          row.user_id === userId
            ? {
                ...row,
                saving: false,
                rowError: message,
                rowMessage: null,
              }
            : row,
        ),
      );
    }
  };

  return (
    <div className="space-y-4">
      <section className="glass-panel shadow-border p-6 space-y-4">
        <div>
          <p className="pill text-xs">User Bonus / 用户加分</p>
          <h1 className="text-2xl font-semibold text-white">用户加分</h1>
          <p className="text-sm text-muted">
            仅 Yolanda007 可用。搜索结果按用户记录逐条展示；同名、同手机号但不同 app_id 的记录不会合并。
          </p>
        </div>

        <form className="flex flex-col gap-3 md:flex-row" onSubmit={handleSearch}>
          <input
            className="w-full rounded-xl border border-border bg-transparent px-3 py-2 text-sm text-white outline-none placeholder:text-muted"
            placeholder="输入用户名或手机号"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            className="btn-primary min-w-[120px] px-4 py-2 text-sm font-semibold disabled:opacity-60"
            disabled={loading}
          >
            {loading ? "搜索中..." : "搜索"}
          </button>
        </form>

        <div className="text-sm text-muted">{resultSummary}</div>

        {error ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-100">
            {error}
          </div>
        ) : null}
      </section>

      <section className="glass-panel shadow-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[1280px] table-fixed divide-y divide-white/10 text-sm">
            <colgroup>
              <col className="w-[240px]" />
              <col className="w-[180px]" />
              <col className="w-[280px]" />
              <col className="w-[180px]" />
              <col className="w-[160px]" />
              <col className="w-[160px]" />
              <col className="w-[180px]" />
            </colgroup>
            <thead className="bg-white/5">
              <tr className="text-left text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3">用户名</th>
                <th className="px-4 py-3">手机号</th>
                <th className="px-4 py-3">App ID</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">user_score</th>
                <th className="px-4 py-3">img_score</th>
                <th className="px-4 py-3">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((row) => (
                <tr key={row.user_id} className="align-top text-white">
                  <td className="px-4 py-4">
                    <div className="font-medium">{row.user_name || "-"}</div>
                    <div className="truncate text-xs text-muted" title={row.user_id}>
                      {row.user_id}
                    </div>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-muted">{row.phone || "-"}</td>
                  <td
                    className="px-4 py-4 font-mono text-sm text-muted whitespace-nowrap"
                    title={row.app_id || "-"}
                  >
                    {row.app_id || "-"}
                  </td>
                  <td className="px-4 py-4">
                    <input
                      className="w-full min-w-[120px] rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-white outline-none"
                      value={row.roleInput}
                      onChange={(event) => updateRowField(row.user_id, "roleInput", event.target.value)}
                      disabled={row.saving}
                    />
                  </td>
                  <td className="px-4 py-4">
                    <input
                      className="w-full min-w-[100px] rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-white outline-none"
                      value={row.userScoreInput}
                      onChange={(event) => updateRowField(row.user_id, "userScoreInput", event.target.value)}
                      inputMode="numeric"
                      disabled={row.saving}
                    />
                  </td>
                  <td className="px-4 py-4">
                    <input
                      className="w-full min-w-[100px] rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-white outline-none"
                      value={row.imgScoreInput}
                      onChange={(event) => updateRowField(row.user_id, "imgScoreInput", event.target.value)}
                      inputMode="numeric"
                      disabled={row.saving}
                    />
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex min-w-[120px] flex-col gap-2">
                      <button
                        type="button"
                        className="btn-primary px-4 py-2 text-sm font-semibold disabled:opacity-60"
                        onClick={() => void handleSave(row.user_id)}
                        disabled={row.saving}
                      >
                        {row.saving ? "保存中..." : "保存"}
                      </button>
                      {row.rowError ? <span className="text-xs text-red-300">{row.rowError}</span> : null}
                      {row.rowMessage ? <span className="text-xs text-emerald-300">{row.rowMessage}</span> : null}
                    </div>
                  </td>
                </tr>
              ))}
              {searched && !loading && !hasRows ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted">
                    没有匹配的用户记录。
                  </td>
                </tr>
              ) : null}
              {!searched ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted">
                    请输入关键词开始搜索。
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
