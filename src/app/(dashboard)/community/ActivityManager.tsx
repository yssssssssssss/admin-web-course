"use client";

/**
 * 活动管理组件
 * 用于创建、编辑、删除和管理社区活动
 * 集成了Quill富文本编辑器，支持活动详情的编辑和自动保存
 */

import { LazyImage } from "@/components/LazyImage";
import { Pager } from "@/components/dashboard/Pager";
import { useDashboardPage } from "@/hooks/useDashboardPage";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Activity } from "@/lib/services/community";
import {
  Calendar,
  Edit2,
  Trash2,
  Plus,
  Image as ImageIcon
} from "lucide-react";
import { useActivityEditor } from "./useActivityEditor";
import "quill/dist/quill.snow.css";

const emptyForm: Activity = {
  title: "",
  cover_url: "",
  start_at: "",
  end_at: "",
  location: "",
  status: "draft",
};

const uploadCover = async (file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", "community");
  const res = await fetch("/api/uploads/cos", {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error("上传失败");
  const data = await res.json();
  return data.url as string;
};

export function ActivityManager() {
  const [form, setForm] = useState<Activity>(emptyForm);
  const { rows: list, pagination, version, loading, error: listError, goTo, reload: fetchList, replace } =
    useDashboardPage<Activity>("/api/activity/list");
  const rankOf = (index: number) => index + 1 + (pagination ? (pagination.page - 1) * pagination.pageSize : 0);
  const [saving, setSaving] = useState(false);
  // 移除旧的error状态，使用统一的toast提示系统
  // const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragIndex = useRef<number | null>(null);
  const ordering = useRef(false);
  const [isEditorVisible, setIsEditorVisible] = useState<boolean>(false);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  const [showAddButton, setShowAddButton] = useState<boolean>(false);
  // 统一提示弹窗状态
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState<boolean>(false);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToastMessage(message);
    setToastType(type);
    setToastVisible(true);
  }, []);
  const { editorRef, saveCommunityDetail, isLoadingDetail, isSavingDetail, lastSaved, autoSaveCountdown } =
    useActivityEditor(isEditorVisible ? form.id : undefined, uploadCover, showToast);

  const openFilePicker = () => fileInputRef.current?.click();

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setSaving(true);
      const url = await uploadCover(file);
      setForm((prev) => ({ ...prev, cover_url: url }));
      // 显示上传成功提示
      showToast("上传成功", 'success');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "上传失败";
      showToast(errorMessage, 'error');
    } finally {
      setSaving(false);
      event.target.value = "";
    }
  };

  // 活动保存后同步保存活动详情
  const handleSubmit = async () => {
    // 前端表单验证
    if (!form.title || form.title.trim() === "") {
      showToast("活动标题不能为空", 'error');
      return;
    }
    
    setSaving(true);
    try {
      const submitForm = { ...form };
      delete submitForm.sort_number;
      const path = form.id ? `/api/activity/update/${form.id}` : "/api/activity/create";
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submitForm),
      });
      
      // 获取响应数据
      const responseData = await res.json();
      
      if (!res.ok) {
        // 处理服务器返回的错误
        const errorMsg = responseData.error || "保存失败";
        throw new Error(errorMsg);
      }
      
      // 如果活动已保存且编辑器可见，同步保存活动详情
      if (form.id && isEditorVisible) {
        await saveCommunityDetail();
      }
      
      // 处理新建活动的情况
      if (!form.id) {
        // 获取创建成功的活动数据
        const createdActivity = responseData.data;
        // 将新创建的活动数据绑定到表单
        setForm(createdActivity);
        // 自动打开编辑器
        setIsEditorVisible(true);
        // 显示成功弹窗
        setShowSuccessModal(true);
      }
      
      // 刷新活动列表
      if (form.id) fetchList();
      else goTo(Math.ceil(responseData.data.sort_number / (pagination?.pageSize ?? 20)));
      
      // 显示成功提示
      showToast("保存成功", 'success');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "保存失败";
      showToast(errorMessage, 'error');
    } finally {
      setSaving(false);
    }
  };
  
  // 弹窗自动关闭效果
  useEffect(() => {
    if (showSuccessModal) {
      const timer = setTimeout(() => {
        setShowSuccessModal(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [showSuccessModal]);
  
  // 控制添加按钮的显示和隐藏
  useEffect(() => {
    // 当处于编辑状态且编辑器可见时，显示添加按钮
    if (form.id && isEditorVisible) {
      setShowAddButton(true);
    } else {
      setShowAddButton(false);
    }
  }, [form.id, isEditorVisible]);
  
  // 提示弹窗自动关闭效果
  useEffect(() => {
    if (toastVisible) {
      const timer = setTimeout(() => {
        setToastVisible(false);
        setToastMessage(null);
      }, 5000); // 5秒后自动关闭
      return () => clearTimeout(timer);
    }
  }, [toastVisible]);
  
  const handleDelete = async (id?: string) => {
    if (!id) return;
    if (saving || ordering.current || !confirm("确认删除该活动？")) return;
    try {
      const res = await fetch(`/api/activity/delete/${id}`, { method: "POST" });
      if (!res.ok) throw new Error("删除失败");
      fetchList();
      // 显示删除成功提示
      showToast("删除成功", 'success');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "删除失败";
      showToast(errorMessage, 'error');
    }
  };

  const handleEdit = (item: Activity) => {
    setForm(item);
    setIsEditorVisible(true);
  };

  // 点击添加按钮的处理
  const handleAddButtonClick = () => {
    // 切换至添加状态，重置form状态
    setForm(emptyForm);
    // 隐藏添加按钮
    setShowAddButton(false);
    // 隐藏编辑器
    setIsEditorVisible(false);
  };

  const moveActivity = async (id: string | undefined, rank: number) => {
    if (!id || saving || ordering.current || !pagination || !version) return;
    if (!Number.isInteger(rank) || rank < 1 || rank > pagination.total) {
      showToast(`序号范围为 1 到 ${pagination.total}`, "error");
      return;
    }
    ordering.current = true;
    setSaving(true);
    try {
      const res = await fetch("/api/activity/sort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, rank, version, pageSize: pagination.pageSize }),
      });
      const result = await res.json();
      if (!res.ok || result.success !== true) throw new Error(result.error || "保存排序失败");
      replace(result);
      showToast("排序已保存", "success");
    } catch (err) {
      fetchList();
      showToast(err instanceof Error ? err.message : "保存排序失败", "error");
    } finally {
      ordering.current = false;
      setSaving(false);
    }
  };

  const handleDropAt = (targetIndex: number) => {
    const from = dragIndex.current;
    dragIndex.current = null;
    if (from !== null && from !== targetIndex) void moveActivity(list[from]?.id, rankOf(targetIndex));
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(360px,1fr)_minmax(360px,1fr)]">
      {/* 左侧活动列表 */}
      <section className="glass-panel overflow-hidden flex flex-col xl:row-span-2">
        <div className="flex items-center justify-between border-b border-white/5 px-6 py-5">
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight">活动列表</h3>
            <p className="text-xs text-muted mt-1">页内拖拽排序，输入全局序号可跨页移动</p>
          </div>
          <span className="pill bg-primary/10 text-primary border-primary/20 text-xs font-bold">
            {pagination?.total ?? "…"} 个活动
          </span>
        </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar bg-black/20">
            {listError ? <p role="alert">{listError}</p> : loading ? (
              <div className="flex h-full items-center justify-center text-sm text-muted">加载中...</div>
            ) : list.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center text-muted py-12">
                <div className="text-4xl mb-4 opacity-20">📋</div>
                <h4 className="text-lg font-semibold mb-2">暂无活动</h4>
                <p className="text-sm">您还没有创建任何活动，点击右侧“创建活动”按钮开始创建</p>
              </div>
            ) : (
              list.map((item, idx) => (
                <div
                  key={item.id}
                  className={`glass-card group relative flex items-center gap-4 p-5 pr-24 transition-all hover:bg-white/5 hover:border-white/10 hover:-translate-y-0.5 cursor-pointer ${form.id === item.id ? 'bg-blue-600/10 border-2 border-blue-500/50 shadow-lg shadow-blue-500/10 ring-2 ring-blue-500/30 ring-offset-2 ring-offset-gray-800' : ''}`}
                  style={form.id === item.id ? { 
                    backgroundColor: 'rgba(59, 130, 246, 0.1) !important',
                    borderColor: 'rgba(59, 130, 246, 0.5) !important',
                    boxShadow: '0 10px 15px -3px rgba(59, 130, 246, 0.1) !important'
                  } : {}}
                  draggable={!saving}
                  onDragStart={() => { dragIndex.current = idx; }}
                  onDragEnd={() => { dragIndex.current = null; }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); void handleDropAt(idx); }}
                  onClick={() => handleEdit(item)}
                >
                  {/* 序号输入 */}
                  <div className="flex flex-col items-center justify-center">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      className="h-10 w-14 rounded-lg border border-white/10 bg-white/5 text-center text-sm font-bold text-primary focus:border-primary/50 focus:bg-primary/10 p-0"
                      key={rankOf(idx)}
                      defaultValue={rankOf(idx)}
                      max={pagination?.total}
                      onClick={e => e.stopPropagation()}
                      onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                      onBlur={e => {
                        const rank = e.currentTarget.valueAsNumber;
                        e.currentTarget.value = String(rankOf(idx));
                        if (rank !== rankOf(idx)) void moveActivity(item.id, rank);
                      }}
                      placeholder="#"
                      title="排序序号"
                      disabled={saving}
                    />
                  </div>

                  {/* 内容区域 */}
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="truncate font-semibold text-white text-sm leading-relaxed">{item.title}</h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted/80">
                      <span className="flex items-center gap-1.5">
                        <Calendar size={14} className="opacity-50" />
                        {item.start_at?.slice(5, 10) || "--"} 至 {item.end_at?.slice(5, 10) || "--"}
                      </span>
                      <span className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                        item.status === "published"
                          ? "bg-success/10 text-success border-success/20"
                          : "bg-white/5 text-muted border-white/10"
                      }`}>
                        {item.status === "published" ? "已发布" : "草稿"}
                      </span>
                    </div>
                  </div>

                  {/* 操作按钮 (持续显示) */}
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-3 opacity-100 transition-all duration-200">
                    <button
                      className="h-9 w-9 flex items-center justify-center rounded-lg bg-white/10 text-white/70 hover:bg-primary hover:text-white transition-colors"
                      onClick={(e) => { e.stopPropagation(); handleEdit(item); }}
                      title="编辑"
                    >
                      <Edit2 size={18} />
                    </button>
                    <button
                      className="h-9 w-9 flex items-center justify-center rounded-lg bg-white/10 text-white/70 hover:bg-danger hover:text-white transition-colors"
                      onClick={(e) => { e.stopPropagation(); handleDelete(item.id); }}
                      title="删除"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))
            )}
            
            {/* 添加活动按钮 */}
            {showAddButton && list.length > 0 && (
              <button
                className="w-full btn-primary py-3 text-sm font-semibold disabled:opacity-60 mt-4"
                onClick={handleAddButtonClick}
              >
                + 新建活动
              </button>
            )}
          </div>
          <Pager pagination={pagination} onPage={goTo} disabled={saving} />
        </section>

        <section className="glass-panel p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-white/5">
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight">{form.id ? "编辑活动" : "新建活动"}</h2>
              <p className="text-xs text-muted mt-1">配置活动的基础信息</p>
            </div>
            {(form.id || isEditorVisible) && (
              <button
                className="btn-primary py-2 px-4 text-sm font-semibold disabled:opacity-60"
                onClick={handleSubmit}
                disabled={saving}
              >
                {saving ? "保存中..." : "保存"}
              </button>
            )}
          </div>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted uppercase tracking-wider">活动标题</label>
              <input
                className="w-full px-4 py-2.5 text-sm"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="输入活动标题..."
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-muted uppercase tracking-wider">开始时间</label>
                <input
                  type="date"
                  className="w-full px-4 py-2.5 text-sm"
                  value={form.start_at?.slice(0, 10) || ""}
                  onChange={(e) => setForm((prev) => ({ ...prev, start_at: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-muted uppercase tracking-wider">结束时间</label>
                <input
                  type="date"
                  className="w-full px-4 py-2.5 text-sm"
                  value={form.end_at?.slice(0, 10) || ""}
                  onChange={(e) => setForm((prev) => ({ ...prev, end_at: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted uppercase tracking-wider">活动地点</label>
              <input
                className="w-full px-4 py-2.5 text-sm"
                value={form.location || ""}
                onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                placeholder="例：上海 · 徐汇咖啡厅"
              />
            </div>



            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-muted uppercase tracking-wider">活动封面</label>
                <span className="text-[10px] text-muted/60">{form.cover_url ? "已上传" : "未上传"}</span>
              </div>
              {!form.cover_url && (
                <div
                  className="group relative mt-2 flex h-32 w-full cursor-pointer items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/5 transition-all hover:bg-white/10 hover:border-primary/50"
                  onClick={openFilePicker}
                >
                  <div className="flex flex-col items-center gap-2 text-muted group-hover:text-primary transition-colors">
                    <div className="p-3 rounded-full bg-white/5 group-hover:bg-primary/10 transition-colors">
                      <Plus size={24} />
                    </div>
                    <p className="text-xs font-medium">点击上传封面</p>
                  </div>
                </div>
              )}
              {form.cover_url && (
                <div className="group relative h-40 w-full overflow-hidden rounded-xl border border-white/10">
                  <LazyImage src={form.cover_url} alt="活动封面" width={480} height={160}
                    className="w-full h-full transition-transform duration-500 group-hover:scale-105" sizes="(max-width: 640px) 90vw, 480px" />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      onClick={openFilePicker}
                      className="flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md px-3 py-2 text-xs font-medium text-white border border-white/20 hover:bg-white/20 transition-all hover:scale-105"
                    >
                      <ImageIcon size={16} />
                      更换封面
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted uppercase tracking-wider">状态</label>
              <select
                className="w-full px-3 py-2.5 text-sm"
                value={form.status}
                onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value as Activity["status"] }))}
              >
                <option value="draft">草稿</option>
                <option value="published">已发布</option>
              </select>
            </div>

            {!form.id && (
              <button
                className="w-full btn-primary py-3 text-sm font-semibold disabled:opacity-60 mt-2"
                onClick={handleSubmit}
                disabled={saving}
              >
                {saving ? "保存中..." : "创建活动"}
              </button>
            )}
          </div>
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />
        </section>

      {/* 活动详情编辑 */}
      {isEditorVisible && form.id && (
        <section key={form.id} className="glass-panel p-6 space-y-4 xl:col-start-2 xl:row-start-1">
              <div className="flex items-center justify-between pb-4 border-b border-white/5">
              <h2 className="text-lg font-bold text-white tracking-tight">活动详情编辑</h2>
              <div className="flex items-center gap-3">
                <div className="text-xs flex items-center gap-3">
                  {lastSaved && (
                    <span className="text-success flex items-center gap-1">
                      上次保存：{lastSaved}
                    </span>
                  )}
                  <span className="text-muted">
                    自动保存：{autoSaveCountdown}秒
                  </span>
                </div>
                <button
                  onClick={saveCommunityDetail}
                  className="btn-primary py-2 px-4 text-sm font-semibold disabled:opacity-60"
                  disabled={isSavingDetail || isLoadingDetail}
                  title="手动保存活动详情"
                >
                  {isSavingDetail ? (
                    <span className="animate-pulse">保存中...</span>
                  ) : (
                    <span>保存</span>
                  )}
                </button>
              </div>
            </div>
            <div className="relative">
              {isLoadingDetail && (
                <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-10">
                  <div className="flex flex-col items-center gap-2">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
                    <span className="text-sm text-muted">加载中...</span>
                  </div>
                </div>
              )}
              <div 
                ref={editorRef} 
                className="h-[600px] bg-white rounded-lg overflow-hidden"
                style={{
                  '--quill-toolbar-bg': '#FFFFFF',
                  '--quill-text-color': '#272727ff',
                  '--quill-min-height': '600px'
                } as React.CSSProperties}
              />
              <style jsx global>{`
                /* 工具栏样式调整：强制白色背景，覆盖所有可能的全局样式 */
                .ql-toolbar {
                  background-color: #ffffff !important;
                  border: 1px solid #e0e0e0 !important;
                  border-radius: 4px 4px 0 0 !important;
                }
                
                /* 编辑器容器样式调整 */
                .ql-container {
                  border: 1px solid #e0e0e0 !important;
                  border-radius: 0 0 4px 4px !important;
                  min-height: var(--quill-min-height) !important;
                }
                
                /* 编辑区域样式调整 */
                .ql-editor {
                  color: var(--quill-text-color) !important;
                  min-height: var(--quill-min-height) !important;
                  font-size: 14px !important;
                  line-height: 1.5 !important;
                  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif !important;
                  background-color: #ffffff !important;
                  white-space: pre-wrap !important;
                  word-wrap: break-word !important;
                  padding: 1em !important;
                }
                
                /* 统一段落样式 */
                .ql-editor p {
                  font-size: 14px !important;
                  line-height: 1.6 !important;
                  margin: 1em 0 !important;
                  color: #333333 !important;
                  display: block !important;
                }
                
                /* 占位符样式调整 */
                .ql-editor.ql-blank::before {
                  color: #999999 !important;
                  font-style: normal !important;
                }
                
                /* 确保Quill编辑器整体高度 */
                .ql-container.ql-snow {
                  height: calc(100% - 42px) !important;
                }
                
                /* 文本颜色调整 */
                .ql-editor p,
                .ql-editor h1,
                .ql-editor h2,
                .ql-editor h3,
                .ql-editor h4,
                .ql-editor h5,
                .ql-editor h6,
                .ql-editor li {
                  color: var(--quill-text-color) !important;
                }
                
                /* 统一图片样式 */
                .ql-editor img {
                  max-width: 100% !important;
                  height: auto !important;
                  margin: 1.5em 0 !important;
                  border-radius: 0.5rem !important;
                  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15) !important;
                  display: block !important;
                }
                
                /* 统一文本样式 */
                .ql-editor strong,
                .ql-editor b {
                  font-weight: bold !important;
                }
                
                .ql-editor em,
                .ql-editor i {
                  font-style: italic !important;
                }
                
                .ql-editor u {
                  text-decoration: underline !important;
                }
                
                .ql-editor s {
                  text-decoration: line-through !important;
                }
                
                /* 统一标题样式 */
                .ql-editor h1 {
                  font-size: 2.5em !important;
                  font-weight: bold !important;
                  margin: 1.5em 0 0.5em 0 !important;
                  color: #1a1a1a !important;
                  display: block !important;
                }
                
                .ql-editor h2 {
                  font-size: 2em !important;
                  font-weight: bold !important;
                  margin: 1.5em 0 0.5em 0 !important;
                  color: #1a1a1a !important;
                  display: block !important;
                }
                
                .ql-editor h3 {
                  font-size: 1.5em !important;
                  font-weight: bold !important;
                  margin: 1.5em 0 0.5em 0 !important;
                  color: #1a1a1a !important;
                  display: block !important;
                }
                
                .ql-editor h4 {
                  font-size: 1.25em !important;
                  font-weight: bold !important;
                  margin: 1.5em 0 0.5em 0 !important;
                  color: #1a1a1a !important;
                  display: block !important;
                }
                
                .ql-editor h5 {
                  font-size: 1.1em !important;
                  font-weight: bold !important;
                  margin: 1.5em 0 0.5em 0 !important;
                  color: #1a1a1a !important;
                  display: block !important;
                }
                
                .ql-editor h6 {
                  font-size: 1em !important;
                  font-weight: bold !important;
                  margin: 1.5em 0 0.5em 0 !important;
                  color: #1a1a1a !important;
                  display: block !important;
                }
              `}</style>
            </div>
          </section>
      )}
    
    {/* 活动创建成功弹窗 */}
    {showSuccessModal && (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-gray-800 rounded-xl p-6 max-w-sm w-full mx-4 border border-gray-700">
          <div className="text-center">
            <div className="text-4xl mb-4 text-success">🎉</div>
            <h3 className="text-lg font-semibold text-white mb-2">活动创建成功</h3>
            <p className="text-sm text-gray-300 mb-6">活动添加成功，开始编辑活动详情吧！</p>
            <button
              className="btn-primary py-2 px-4 text-sm font-semibold"
              onClick={() => setShowSuccessModal(false)}
            >
              知道了
            </button>
          </div>
        </div>
      </div>
    )}
    
    {/* 统一提示弹窗 */}
    {toastVisible && toastMessage && (
      <div 
        className={`fixed bottom-6 right-6 ${toastType === 'success' ? 'bg-green-500/90' : 'bg-red-500/90'} text-white px-4 py-3 rounded-lg shadow-lg z-50 flex items-center gap-2 transform transition-all duration-300 ease-in-out animate-slideIn`}
      >
        <div className="text-lg">{toastType === 'success' ? '✓' : '⚠️'}</div>
        <span className="text-sm font-medium">{toastMessage}</span>
        <button
          className="ml-auto text-white hover:text-white/80 transition-colors"
          onClick={() => {
            setToastVisible(false);
            setToastMessage(null);
          }}
          title="关闭提示"
        >
          ✕
        </button>
      </div>
    )}
    
  </div>
  );
}
