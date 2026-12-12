"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckSquare, ChevronDown, ExternalLink, QrCode, RefreshCw, Rocket, Send, ShieldCheck, UploadCloud } from "lucide-react";

interface ComponentStatus {
  config: {
    hasAppId: boolean;
    hasAppSecret: boolean;
    hasToken: boolean;
    hasEncodingAesKey: boolean;
    hasCallbackBaseUrl: boolean;
  };
  state: {
    hasTicket: boolean;
    hasComponentAccessToken: boolean;
    componentAccessTokenExpiresAt?: number;
    preAuthCodeExpiresAt?: number;
    lastEvent?: {
      infoType?: string;
      receivedAt: string;
      authorizerAppId?: string;
    };
    lastAuthorizationExchange?: {
      authorizerAppId?: string;
      infoType?: string;
      hasAuthorizationCode: boolean;
      hasRefreshToken?: boolean;
      error?: string;
      receivedAt: string;
    };
    authorizers: Array<{
      authorizerAppId: string;
      authorizedAt: string;
      updatedAt: string;
      status: "authorized" | "unauthorized";
      hasRefreshToken: boolean;
      latestUpload?: {
        templateId: number;
        userVersion: string;
        userDesc: string;
        extJson: string;
        uploadedAt: string;
      };
      latestAudit?: {
        auditId?: number;
        status?: number;
        reason?: string;
        screenShot?: string;
        submittedAt?: string;
        updatedAt: string;
      };
      latestRelease?: {
        releasedAt: string;
      };
    }>;
  };
  storage: {
    stateFile: string;
  };
}

interface AuthQr {
  authUrl: string;
  launchUrl: string;
  qrCodeSvg: string;
  expiresIn: number;
}

type BatchAction = "" | "upload" | "submitAudit" | "checkAudit" | "release";

interface BatchResult {
  action: BatchAction;
  status: "pending" | "running" | "success" | "failed";
  message: string;
  updatedAt?: string;
}

const configLabels: Array<[keyof ComponentStatus["config"], string]> = [
  ["hasAppId", "第三方平台 AppID"],
  ["hasAppSecret", "第三方平台 Secret"],
  ["hasToken", "消息校验 Token"],
  ["hasEncodingAesKey", "消息加解密 Key"],
  ["hasCallbackBaseUrl", "回调域名"],
];

function formatTime(value?: string | number) {
  if (!value) return "-";
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("zh-CN", { hour12: false });
}

function formatAuditStatus(status?: number) {
  if (status === 0) return "审核成功";
  if (status === 1) return "审核被拒";
  if (status === 2) return "审核中";
  if (status === 3) return "已撤回";
  if (status === 4) return "审核延后";
  return "-";
}

function formatBatchAction(action: BatchAction) {
  if (action === "upload") return "体验版分发";
  if (action === "submitAudit") return "提交审核";
  if (action === "checkAudit") return "查询审核";
  if (action === "release") return "发布上线";
  return "-";
}

function buildDefaultExtJson(authorizerAppId: string) {
  return JSON.stringify({
    extEnable: true,
    extAppid: authorizerAppId,
    directCommit: false,
  });
}

function buildExtJsonForAuthorizer(baseExtJson: string, authorizerAppId: string) {
  const parsed = JSON.parse(baseExtJson || "{}") as Record<string, unknown>;
  return JSON.stringify({
    ...parsed,
    extEnable: parsed.extEnable ?? true,
    extAppid: authorizerAppId,
  });
}

export function WechatAuthorizationsClient() {
  const [status, setStatus] = useState<ComponentStatus | null>(null);
  const [qr, setQr] = useState<AuthQr | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [syncingAuthorizers, setSyncingAuthorizers] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [uploadingCode, setUploadingCode] = useState(false);
  const [error, setError] = useState("");
  const [publishMessage, setPublishMessage] = useState("");
  const [selectedAuthorizerAppId, setSelectedAuthorizerAppId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [userVersion, setUserVersion] = useState("1.0.0");
  const [userDesc, setUserDesc] = useState("初始化体验版");
  const [extJson, setExtJson] = useState('{"extEnable":true,"extAppid":"","directCommit":false}');
  const [trialQrUrl, setTrialQrUrl] = useState("");
  const [submittingAudit, setSubmittingAudit] = useState(false);
  const [checkingAudit, setCheckingAudit] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [singleAccountToolsOpen, setSingleAccountToolsOpen] = useState(false);
  const [selectedBatchAppIds, setSelectedBatchAppIds] = useState<string[]>([]);
  const [batchSelectionInitialized, setBatchSelectionInitialized] = useState(false);
  const [batchRunningAction, setBatchRunningAction] = useState<BatchAction>("");
  const [batchResults, setBatchResults] = useState<Record<string, BatchResult>>({});
  const [batchTemplateId, setBatchTemplateId] = useState("");
  const [batchUserVersion, setBatchUserVersion] = useState("1.0.0");
  const [batchUserDesc, setBatchUserDesc] = useState("批量体验版");
  const [batchExtJson, setBatchExtJson] = useState('{"extEnable":true,"extAppid":"","directCommit":false}');
  const [auditJson, setAuditJson] = useState(JSON.stringify({
    item_list: [
      {
        address: "pages/index/index",
        tag: "教育",
        first_class: "",
        second_class: "",
        title: "首页",
      },
    ],
  }, null, 2));

  const configReady = useMemo(() => {
    if (!status) return false;
    return Object.values(status.config).every(Boolean);
  }, [status]);

  const canGenerate = Boolean(status?.state.hasTicket && configReady);
  const activeAuthorizers = useMemo(
    () => status?.state.authorizers.filter((item) => item.status === "authorized") ?? [],
    [status?.state.authorizers],
  );
  const selectedAuthorizer = activeAuthorizers.find((item) => item.authorizerAppId === selectedAuthorizerAppId);
  const latestUpload = selectedAuthorizer?.latestUpload;
  const allActiveSelected = activeAuthorizers.length > 0 && activeAuthorizers.every((item) => selectedBatchAppIds.includes(item.authorizerAppId));
  const selectedDistributionTargets = activeAuthorizers.filter((item) => selectedBatchAppIds.includes(item.authorizerAppId));
  const batchTemplateNumber = batchTemplateId.trim() === "" ? NaN : Number(batchTemplateId);
  const distributedCount = selectedDistributionTargets.filter((item) => (
    item.latestUpload?.templateId === batchTemplateNumber
    && item.latestUpload?.userVersion === batchUserVersion
  )).length;
  const releaseReadyCount = selectedDistributionTargets.filter((item) => item.latestAudit?.status === 0).length;

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    setError("");
    try {
      const response = await fetch("/api/wechat/component/status", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "读取状态失败");
      setStatus(data);
      if (!selectedAuthorizerAppId && data.state?.authorizers?.length) {
        const first = data.state.authorizers.find((item: ComponentStatus["state"]["authorizers"][number]) => item.status === "authorized");
        if (first) setSelectedAuthorizerAppId(first.authorizerAppId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "读取状态失败");
    } finally {
      setLoadingStatus(false);
    }
  }, [selectedAuthorizerAppId]);

  const syncAuthorizers = async () => {
    setSyncingAuthorizers(true);
    setError("");
    setPublishMessage("");
    try {
      const response = await fetch("/api/wechat/component/sync-authorizers", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "同步授权列表失败");
      setPublishMessage(`同步完成：共 ${data.totalCount} 个，已同步 ${data.syncedCount} 个`);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "同步授权列表失败");
    } finally {
      setSyncingAuthorizers(false);
    }
  };

  const uploadTrial = async () => {
    setUploadingCode(true);
    setError("");
    setPublishMessage("");
    setTrialQrUrl("");
    try {
      const response = await fetch("/api/wechat/component/code/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorizerAppId: selectedAuthorizerAppId,
          templateId: Number(templateId),
          userVersion,
          userDesc,
          extJson,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "上传体验版失败");
      setPublishMessage(`体验版上传成功：${formatTime(data.uploadedAt)}`);
      setTrialQrUrl(`/api/wechat/component/code/qrcode?authorizerAppId=${encodeURIComponent(selectedAuthorizerAppId)}&t=${Date.now()}`);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "上传体验版失败");
    } finally {
      setUploadingCode(false);
    }
  };

  const submitAuditRequest = async () => {
    setSubmittingAudit(true);
    setError("");
    setPublishMessage("");
    try {
      const auditBody = JSON.parse(auditJson) as Record<string, unknown>;
      const response = await fetch("/api/wechat/component/code/submit-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorizerAppId: selectedAuthorizerAppId,
          ...auditBody,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "提交审核失败");
      setPublishMessage(`提交审核成功：审核 ID ${data.auditId}`);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交审核失败");
    } finally {
      setSubmittingAudit(false);
    }
  };

  const checkAuditStatus = async () => {
    setCheckingAudit(true);
    setError("");
    setPublishMessage("");
    try {
      const response = await fetch("/api/wechat/component/code/audit-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorizerAppId: selectedAuthorizerAppId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "查询审核状态失败");
      setPublishMessage(`审核状态：${formatAuditStatus(data.status)}${data.reason ? `，原因：${data.reason}` : ""}`);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "查询审核状态失败");
    } finally {
      setCheckingAudit(false);
    }
  };

  const releaseVersion = async () => {
    setReleasing(true);
    setError("");
    setPublishMessage("");
    try {
      const response = await fetch("/api/wechat/component/code/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorizerAppId: selectedAuthorizerAppId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "发布上线失败");
      setPublishMessage(`发布上线成功：${formatTime(data.releasedAt)}`);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "发布上线失败");
    } finally {
      setReleasing(false);
    }
  };

  const setBatchResult = (authorizerAppId: string, result: BatchResult) => {
    setBatchResults((current) => ({
      ...current,
      [authorizerAppId]: {
        ...result,
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const toggleBatchAuthorizer = (authorizerAppId: string) => {
    setBatchSelectionInitialized(true);
    setSelectedBatchAppIds((current) => (
      current.includes(authorizerAppId)
        ? current.filter((item) => item !== authorizerAppId)
        : [...current, authorizerAppId]
    ));
  };

  const toggleAllBatchAuthorizers = () => {
    setBatchSelectionInitialized(true);
    setSelectedBatchAppIds(allActiveSelected ? [] : activeAuthorizers.map((item) => item.authorizerAppId));
  };

  const runBatchAction = async (action: Exclude<BatchAction, "">) => {
    if (!selectedBatchAppIds.length) return;

    setBatchRunningAction(action);
    setError("");
    setPublishMessage("");

    try {
      const auditBody = action === "submitAudit" ? JSON.parse(auditJson) as Record<string, unknown> : null;

      for (const authorizerAppId of selectedBatchAppIds) {
        const target = activeAuthorizers.find((item) => item.authorizerAppId === authorizerAppId);
        if (!target) continue;

        setBatchResult(authorizerAppId, {
          action,
          status: "running",
          message: "处理中",
        });

        try {
          if (action === "submitAudit" && !target.latestUpload) {
            throw new Error("请先分发体验版");
          }
          if (action === "release" && target.latestAudit?.status !== 0) {
            throw new Error("审核通过后才能发布");
          }

          let response: Response;
          if (action === "upload") {
            response = await fetch("/api/wechat/component/code/upload", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                authorizerAppId,
                templateId: Number(batchTemplateId),
                userVersion: batchUserVersion,
                userDesc: batchUserDesc,
                extJson: buildExtJsonForAuthorizer(batchExtJson, authorizerAppId),
              }),
            });
          } else if (action === "submitAudit") {
            response = await fetch("/api/wechat/component/code/submit-audit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                authorizerAppId,
                ...auditBody,
              }),
            });
          } else if (action === "checkAudit") {
            response = await fetch("/api/wechat/component/code/audit-status", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ authorizerAppId }),
            });
          } else {
            response = await fetch("/api/wechat/component/code/release", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ authorizerAppId }),
            });
          }

          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "操作失败");

          const message = action === "upload"
            ? `体验版已上传：${formatTime(data.uploadedAt)}`
            : action === "submitAudit"
              ? `已提交审核：${data.auditId}`
              : action === "checkAudit"
                ? `审核状态：${formatAuditStatus(data.status)}${data.reason ? `，${data.reason}` : ""}`
                : `已发布：${formatTime(data.releasedAt)}`;

          setBatchResult(authorizerAppId, {
            action,
            status: "success",
            message,
          });
        } catch (err) {
          setBatchResult(authorizerAppId, {
            action,
            status: "failed",
            message: err instanceof Error ? err.message : "操作失败",
          });
        }
      }

      setPublishMessage("版本分发操作已完成");
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "批量操作失败");
    } finally {
      setBatchRunningAction("");
    }
  };

  const generateQr = async () => {
    setGenerating(true);
    setError("");
    try {
      const response = await fetch("/api/wechat/component/auth-url", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "生成授权二维码失败");
      setQr(data);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成授权二维码失败");
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!selectedAuthorizerAppId) return;

    if (latestUpload) {
      setTemplateId(String(latestUpload.templateId));
      setUserVersion(latestUpload.userVersion);
      setUserDesc(latestUpload.userDesc);
      setExtJson(latestUpload.extJson);
      setTrialQrUrl(`/api/wechat/component/code/qrcode?authorizerAppId=${encodeURIComponent(selectedAuthorizerAppId)}&uploadedAt=${encodeURIComponent(latestUpload.uploadedAt)}`);
      return;
    }

    setExtJson(buildDefaultExtJson(selectedAuthorizerAppId));
    setTrialQrUrl("");
  }, [selectedAuthorizerAppId, latestUpload]);

  useEffect(() => {
    if (!batchSelectionInitialized && !selectedBatchAppIds.length && activeAuthorizers.length) {
      setSelectedBatchAppIds(activeAuthorizers.map((item) => item.authorizerAppId));
      setBatchSelectionInitialized(true);
    }
  }, [activeAuthorizers, batchSelectionInitialized, selectedBatchAppIds.length]);

  useEffect(() => {
    if (latestUpload) {
      setBatchTemplateId(String(latestUpload.templateId));
      setBatchUserVersion(latestUpload.userVersion);
      setBatchUserDesc(latestUpload.userDesc);
      setBatchExtJson(latestUpload.extJson);
    }
  }, [latestUpload]);

  return (
    <div className="space-y-4">
      <section className="glass-panel shadow-border p-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="pill text-xs">WeChat / 第三方平台</p>
            <h1 className="mt-3 text-2xl font-semibold text-white">小程序授权管理</h1>
            <p className="mt-2 text-sm text-muted">
              生成客户小程序管理员扫码授权的二维码，并查看当前授权状态。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadStatus}
              className="btn-secondary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition"
              disabled={loadingStatus}
            >
              <RefreshCw size={16} className={loadingStatus ? "animate-spin" : ""} />
              刷新状态
            </button>
            <button
              type="button"
              onClick={syncAuthorizers}
              className="btn-secondary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition"
              disabled={syncingAuthorizers}
            >
              <RefreshCw size={16} className={syncingAuthorizers ? "animate-spin" : ""} />
              同步授权列表
            </button>
            <button
              type="button"
              onClick={generateQr}
              className="btn-primary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canGenerate || generating}
              title={!canGenerate ? "需要先收到微信 Ticket" : undefined}
            >
              <QrCode size={16} />
              {generating ? "生成中" : "生成授权二维码"}
            </button>
          </div>
        </div>
      </section>

      {error ? (
        <section className="rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100">
          {error}
        </section>
      ) : null}

      {publishMessage ? (
        <section className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
          {publishMessage}
        </section>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="glass-panel shadow-border p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-primary" />
            <h2 className="text-lg font-semibold text-white">接入状态</h2>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {configLabels.map(([key, label]) => {
              const ok = Boolean(status?.config[key]);
              return (
                <div key={key} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="text-sm text-white">{label}</div>
                  <div className={ok ? "mt-1 text-xs text-emerald-300" : "mt-1 text-xs text-amber-300"}>
                    {ok ? "已配置" : "未配置"}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="text-sm text-white">微信 Ticket</div>
              <div className={status?.state.hasTicket ? "mt-1 text-xs text-emerald-300" : "mt-1 text-xs text-amber-300"}>
                {status?.state.hasTicket ? "已收到" : "未收到"}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="text-sm text-white">最近微信事件</div>
              <div className="mt-1 text-xs text-muted">
                {status?.state.lastEvent?.infoType || "-"} · {formatTime(status?.state.lastEvent?.receivedAt)}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-white/10 bg-white/[0.03] p-3">
            <div className="text-sm text-white">最近授权换取</div>
            <div className="mt-2 grid gap-2 text-xs text-muted md:grid-cols-2">
              <div>来源：{status?.state.lastAuthorizationExchange?.infoType || "-"}</div>
              <div>小程序：{status?.state.lastAuthorizationExchange?.authorizerAppId || "-"}</div>
              <div>
                授权码：{status?.state.lastAuthorizationExchange
                  ? (status.state.lastAuthorizationExchange.hasAuthorizationCode ? "已收到" : "未收到")
                  : "-"}
              </div>
              <div>
                长期凭证：{status?.state.lastAuthorizationExchange
                  ? (status.state.lastAuthorizationExchange.hasRefreshToken ? "已换取" : "未换取")
                  : "-"}
              </div>
              <div>时间：{formatTime(status?.state.lastAuthorizationExchange?.receivedAt)}</div>
              <div className={status?.state.lastAuthorizationExchange?.error ? "text-red-200" : ""}>
                错误：{status?.state.lastAuthorizationExchange?.error || "-"}
              </div>
            </div>
          </div>
        </section>

        <section className="glass-panel shadow-border p-5">
          <h2 className="text-lg font-semibold text-white">授权二维码</h2>
          <div className="mt-4 flex min-h-[260px] items-center justify-center rounded-lg bg-white p-3">
            {qr?.qrCodeSvg ? (
              <div
                className="h-60 w-60"
                dangerouslySetInnerHTML={{ __html: qr.qrCodeSvg }}
              />
            ) : (
              <div className="text-center text-sm text-slate-500">
                {canGenerate ? "点击生成授权二维码" : "等待微信 Ticket 后可生成"}
              </div>
            )}
          </div>
          {qr ? (
            <a
              href={qr.launchUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-2 text-sm text-blue-200 hover:text-blue-100"
            >
              <ExternalLink size={15} />
              打开授权链接
            </a>
          ) : null}
        </section>
      </div>

      <section className="glass-panel shadow-border p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-primary" />
            <h2 className="text-lg font-semibold text-white">已授权小程序</h2>
          </div>
          <span className="pill text-[11px]">{status?.state.authorizers.length || 0} 个</span>
        </div>
        <div className="mt-4 overflow-hidden rounded-lg border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/[0.04] text-muted">
              <tr>
                <th className="w-12 px-4 py-3 font-medium">
                  <button
                    type="button"
                    onClick={toggleAllBatchAuthorizers}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/20 text-muted transition hover:text-white"
                    title={allActiveSelected ? "取消全选" : "全选"}
                  >
                    {allActiveSelected ? <CheckSquare size={15} /> : null}
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">小程序 AppID</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium">长期凭证</th>
                <th className="px-4 py-3 font-medium">授权时间</th>
                <th className="px-4 py-3 font-medium">最近体验版</th>
                <th className="px-4 py-3 font-medium">更新时间</th>
              </tr>
            </thead>
            <tbody>
              {status?.state.authorizers.length ? (
                status.state.authorizers.map((item) => (
                  <tr key={item.authorizerAppId} className="border-t border-white/10">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedBatchAppIds.includes(item.authorizerAppId)}
                        onChange={() => toggleBatchAuthorizer(item.authorizerAppId)}
                        className="h-4 w-4 accent-blue-500"
                        disabled={item.status !== "authorized"}
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-white">{item.authorizerAppId}</td>
                    <td className="px-4 py-3 text-emerald-300">{item.status === "authorized" ? "已授权" : "已取消"}</td>
                    <td className={item.hasRefreshToken ? "px-4 py-3 text-emerald-300" : "px-4 py-3 text-amber-300"}>
                      {item.hasRefreshToken ? "已保存" : "缺失"}
                    </td>
                    <td className="px-4 py-3 text-muted">{formatTime(item.authorizedAt)}</td>
                    <td className="px-4 py-3 text-muted">
                      {item.latestUpload ? `模板 ${item.latestUpload.templateId} / ${item.latestUpload.userVersion}` : "-"}
                    </td>
                    <td className="px-4 py-3 text-muted">{formatTime(item.updatedAt)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted">
                    暂无授权记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="glass-panel shadow-border p-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CheckSquare size={18} className="text-primary" />
              <h2 className="text-lg font-semibold text-white">软件版本分发中心</h2>
            </div>
            <p className="mt-2 text-sm text-muted">
              将同一个模板版本分发到多个已授权小程序，并统一推进体验版、审核和发布。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="pill text-[11px]">目标 {selectedBatchAppIds.length} 个</span>
            <span className="pill text-[11px]">已分发 {distributedCount} 个</span>
            <span className="pill text-[11px]">可发布 {releaseReadyCount} 个</span>
          </div>
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-3">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
              <div className="text-sm font-medium text-white">软件版本</div>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <label className="block text-sm text-muted">
                  模板 ID
                  <input
                    value={batchTemplateId}
                    onChange={(event) => setBatchTemplateId(event.target.value)}
                    className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
                    placeholder="例如 0"
                  />
                </label>
                <label className="block text-sm text-muted">
                  软件版本
                  <input
                    value={batchUserVersion}
                    onChange={(event) => setBatchUserVersion(event.target.value)}
                    className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
                  />
                </label>
                <label className="block text-sm text-muted">
                  版本说明
                  <input
                    value={batchUserDesc}
                    onChange={(event) => setBatchUserDesc(event.target.value)}
                    className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
              <div className="text-sm font-medium text-white">分发配置</div>
              <label className="mt-3 block text-sm text-muted">
                ext_json 模板
                <textarea
                  value={batchExtJson}
                  onChange={(event) => setBatchExtJson(event.target.value)}
                  className="mt-2 min-h-28 w-full rounded-lg border border-white/10 bg-slate-950 p-3 font-mono text-xs text-white"
                />
              </label>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
              <div className="text-sm font-medium text-white">分发动作</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => runBatchAction("upload")}
                  disabled={!selectedBatchAppIds.length || !batchTemplateId || Boolean(batchRunningAction)}
                  className="btn-primary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Rocket size={16} />
                  {batchRunningAction === "upload" ? "分发中" : "分发体验版"}
                </button>
                <button
                  type="button"
                  onClick={() => runBatchAction("submitAudit")}
                  disabled={!selectedBatchAppIds.length || Boolean(batchRunningAction)}
                  className="btn-primary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={16} />
                  {batchRunningAction === "submitAudit" ? "提审中" : "提交审核"}
                </button>
                <button
                  type="button"
                  onClick={() => runBatchAction("checkAudit")}
                  disabled={!selectedBatchAppIds.length || Boolean(batchRunningAction)}
                  className="btn-secondary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw size={16} className={batchRunningAction === "checkAudit" ? "animate-spin" : ""} />
                  查询审核
                </button>
                <button
                  type="button"
                  onClick={() => runBatchAction("release")}
                  disabled={!selectedBatchAppIds.length || Boolean(batchRunningAction)}
                  className="btn-primary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <UploadCloud size={16} />
                  {batchRunningAction === "release" ? "发布中" : "发布上线"}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
            <div className="text-sm font-medium text-white">目标小程序状态</div>
            <div className="mt-3 max-h-[460px] overflow-auto rounded-lg border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.04] text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">小程序</th>
                    <th className="px-3 py-2 font-medium">当前版本</th>
                    <th className="px-3 py-2 font-medium">审核</th>
                    <th className="px-3 py-2 font-medium">本次操作</th>
                    <th className="px-3 py-2 font-medium">结果</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedDistributionTargets.length ? selectedDistributionTargets.map((item) => {
                    const result = batchResults[item.authorizerAppId];
                    return (
                      <tr key={item.authorizerAppId} className="border-t border-white/10">
                        <td className="px-3 py-2 font-mono text-white">{item.authorizerAppId}</td>
                        <td className="px-3 py-2 text-muted">
                          {item.latestUpload ? `模板 ${item.latestUpload.templateId} / ${item.latestUpload.userVersion}` : "-"}
                        </td>
                        <td className="px-3 py-2 text-muted">{formatAuditStatus(item.latestAudit?.status)}</td>
                        <td className="px-3 py-2 text-muted">{formatBatchAction(result?.action || "")}</td>
                        <td className={
                          result?.status === "success"
                            ? "px-3 py-2 text-emerald-300"
                            : result?.status === "failed"
                              ? "px-3 py-2 text-red-200"
                              : result?.status === "running"
                                ? "px-3 py-2 text-blue-200"
                                : "px-3 py-2 text-muted"
                        }>
                          {result?.message || "待执行"}
                        </td>
                      </tr>
                    );
                  }) : (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-muted">请先在上方授权列表选择目标小程序</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="glass-panel shadow-border p-5">
        <button
          type="button"
          onClick={() => setSingleAccountToolsOpen((current) => !current)}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div>
            <div className="flex items-center gap-2">
              <Rocket size={18} className="text-primary" />
              <h2 className="text-lg font-semibold text-white">单账号调试工具</h2>
            </div>
            <p className="mt-2 text-sm text-muted">
              单独验证某一个授权小程序的体验版、审核和发布；日常批量同步优先使用上方分发中心。
            </p>
          </div>
          <ChevronDown
            size={18}
            className={`shrink-0 text-muted transition ${singleAccountToolsOpen ? "rotate-180" : ""}`}
          />
        </button>

        {singleAccountToolsOpen ? (
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center gap-2">
                <Rocket size={16} className="text-primary" />
                <div className="text-sm font-medium text-white">体验版上传</div>
              </div>
              <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
                <div className="space-y-3">
                  <label className="block text-sm text-muted">
                    授权小程序
                    <select
                      value={selectedAuthorizerAppId}
                      onChange={(event) => setSelectedAuthorizerAppId(event.target.value)}
                      className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
                    >
                      <option value="">请选择</option>
                      {activeAuthorizers.map((item) => (
                        <option key={item.authorizerAppId} value={item.authorizerAppId}>
                          {item.authorizerAppId}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="block text-sm text-muted">
                      template_id
                      <input
                        value={templateId}
                        onChange={(event) => setTemplateId(event.target.value)}
                        className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
                        placeholder="例如 1"
                      />
                    </label>
                    <label className="block text-sm text-muted">
                      版本号
                      <input
                        value={userVersion}
                        onChange={(event) => setUserVersion(event.target.value)}
                        className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
                      />
                    </label>
                    <label className="block text-sm text-muted">
                      版本描述
                      <input
                        value={userDesc}
                        onChange={(event) => setUserDesc(event.target.value)}
                        className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
                      />
                    </label>
                  </div>
                  <label className="block text-sm text-muted">
                    ext_json
                    <textarea
                      value={extJson}
                      onChange={(event) => setExtJson(event.target.value)}
                      className="mt-2 min-h-32 w-full rounded-lg border border-white/10 bg-slate-950 p-3 font-mono text-xs text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={uploadTrial}
                    disabled={!selectedAuthorizerAppId || !templateId || uploadingCode}
                    className="btn-primary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Rocket size={16} />
                    {uploadingCode ? "上传中" : "上传体验版"}
                  </button>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                  <div className="text-sm font-medium text-white">体验二维码</div>
                  <div className="mt-4 flex min-h-56 items-center justify-center rounded-lg bg-white p-3">
                    {trialQrUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={trialQrUrl} alt="体验二维码" className="max-h-52 max-w-full" />
                    ) : (
                      <div className="text-center text-sm text-slate-500">上传体验版后显示</div>
                    )}
                  </div>
                  {latestUpload ? (
                    <div className="mt-3 text-xs text-muted">
                      已载入最近体验版：模板 {latestUpload.templateId} / {latestUpload.userVersion}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center gap-2">
                <Send size={16} className="text-primary" />
                <div className="text-sm font-medium text-white">审核与发布</div>
              </div>
              <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_240px]">
                <div className="space-y-3">
                  <label className="block text-sm text-muted">
                    提审参数 JSON
                    <textarea
                      value={auditJson}
                      onChange={(event) => setAuditJson(event.target.value)}
                      className="mt-2 min-h-56 w-full rounded-lg border border-white/10 bg-slate-950 p-3 font-mono text-xs text-white"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={submitAuditRequest}
                      disabled={!selectedAuthorizerAppId || !selectedAuthorizer?.latestUpload || submittingAudit}
                      className="btn-primary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send size={16} />
                      {submittingAudit ? "提交中" : "提交审核"}
                    </button>
                    <button
                      type="button"
                      onClick={checkAuditStatus}
                      disabled={!selectedAuthorizerAppId || checkingAudit}
                      className="btn-secondary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RefreshCw size={16} className={checkingAudit ? "animate-spin" : ""} />
                      查询审核
                    </button>
                    <button
                      type="button"
                      onClick={releaseVersion}
                      disabled={!selectedAuthorizerAppId || selectedAuthorizer?.latestAudit?.status !== 0 || releasing}
                      className="btn-primary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <UploadCloud size={16} />
                      {releasing ? "发布中" : "发布上线"}
                    </button>
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4 text-sm">
                  <div className="font-medium text-white">最近审核</div>
                  <div className="mt-3 space-y-2 text-muted">
                    <div>审核 ID：{selectedAuthorizer?.latestAudit?.auditId || "-"}</div>
                    <div>状态：{formatAuditStatus(selectedAuthorizer?.latestAudit?.status)}</div>
                    <div>提交时间：{formatTime(selectedAuthorizer?.latestAudit?.submittedAt)}</div>
                    <div>更新时间：{formatTime(selectedAuthorizer?.latestAudit?.updatedAt)}</div>
                    <div className={selectedAuthorizer?.latestAudit?.reason ? "text-red-200" : ""}>
                      原因：{selectedAuthorizer?.latestAudit?.reason || "-"}
                    </div>
                  </div>
                  <div className="mt-5 font-medium text-white">最近发布</div>
                  <div className="mt-3 text-muted">
                    {formatTime(selectedAuthorizer?.latestRelease?.releasedAt)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
