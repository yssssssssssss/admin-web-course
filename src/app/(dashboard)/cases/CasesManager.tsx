"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CaseRecord } from "@/lib/services/cases";
import "quill/dist/quill.snow.css";

const emptyCase: CaseRecord = {
  title: "",
  content: "",
  content_html: "",
  images: [],
  tags: [],
  related_products: [],
  status: "draft",
  user_name: "",
  user_avatar: "",
  is_pinned: false,
};

const escapeHtml = (input: string): string => {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

const plainTextToHtml = (text: string): string => {
  if (!text.trim()) return "";
  return `<p>${escapeHtml(text).replace(/\n/g, "<br />")}</p>`;
};

// 产品标签类型
type ProductTag = {
  id: string;
  name: string;
};

// 产品标签管理组件
const ProductTagsSection = ({
  selectedTag,
  onSelectTag
}: {
  selectedTag: string;
  onSelectTag: (tag: string) => void;
}) => {
  const [tags, setTags] = useState<ProductTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [showManage, setShowManage] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchTags = useCallback(async () => {
    try {
      const res = await fetch('/api/product-tags/list');
      if (res.ok) {
        const data = await res.json();
        setTags(data.data || []);
      }
    } catch (err) {
      console.error('获取标签失败', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTags();
  }, [fetchTags]);

  const handleCreate = async () => {
    if (!newTagName.trim() || creating) return;
    setCreating(true);
    try {
      const res = await fetch('/api/product-tags/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newTagName.trim() }),
      });
      if (res.ok) {
        setNewTagName('');
        await fetchTags();
      } else {
        const data = await res.json();
        alert(data.error || '创建失败');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确认删除该标签？')) return;
    try {
      const res = await fetch(`/api/product-tags/delete/${id}`, { method: 'POST' });
      if (res.ok) {
        await fetchTags();
        // 如果删除的是当前选中的标签，清空选择
        const deletedTag = tags.find(t => t.id === id);
        if (deletedTag && deletedTag.name === selectedTag) {
          onSelectTag('');
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-sm text-muted">产品标签</label>
        <button
          type="button"
          className="text-xs text-blue-400 hover:text-blue-300"
          onClick={() => setShowManage(!showManage)}
        >
          {showManage ? '收起' : '管理标签'}
        </button>
      </div>

      {/* 标签选择 */}
      <select
        className="w-full rounded-xl border px-3 py-3 text-sm text-white bg-gray-800/50"
        style={{ borderColor: "var(--border)" }}
        value={selectedTag}
        onChange={(e) => onSelectTag(e.target.value)}
        disabled={loading}
      >
        <option value="">{loading ? '加载中...' : '请选择'}</option>
        {tags.map((tag) => (
          <option key={tag.id} value={tag.name}>{tag.name}</option>
        ))}
      </select>

      {/* 标签管理面板 */}
      {showManage && (
        <div className="mt-3 p-3 rounded-xl bg-gray-800/30 border border-white/10">
          {/* 已有标签 */}
          <div className="flex flex-wrap gap-2 mb-3">
            {tags.length === 0 ? (
              <span className="text-xs text-muted">暂无标签，请添加</span>
            ) : (
              tags.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-700 text-xs text-white"
                >
                  {tag.name}
                  <button
                    type="button"
                    className="text-gray-400 hover:text-red-400"
                    onClick={() => handleDelete(tag.id)}
                  >
                    ×
                  </button>
                </span>
              ))
            )}
          </div>
          {/* 添加新标签 */}
          <div className="flex gap-2">
            <input
              type="text"
              className="flex-1 rounded-lg border px-3 py-2 text-sm text-white bg-gray-800/50"
              style={{ borderColor: "var(--border)" }}
              placeholder="输入新标签名称"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
            <button
              type="button"
              className="px-4 py-2 rounded-lg text-sm bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
              onClick={handleCreate}
              disabled={creating || !newTagName.trim()}
            >
              {creating ? '...' : '添加'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// 状态标签组件
const StatusBadge = ({ status, isPinned }: { status: string; isPinned?: boolean }) => {
  if (status === 'draft') {
    return <span className="text-xs text-orange-400 bg-orange-400/20 px-2 py-0.5 rounded">待审核</span>;
  }
  if (isPinned) {
    return <span className="text-xs text-green-400 bg-green-400/20 px-2 py-0.5 rounded">精华</span>;
  }
  if (status === 'published') {
    return <span className="text-xs text-blue-400 bg-blue-400/20 px-2 py-0.5 rounded">已通过</span>;
  }
  return null;
};

// 列表项组件
const CaseListItem = React.memo(({
  item,
  onReview,
  onEdit,
  onPin,
  onUnpin
}: {
  item: CaseRecord;
  onReview: (item: CaseRecord) => void;
  onEdit: (item: CaseRecord) => void;
  onPin: (id?: string) => void;
  onUnpin: (id?: string) => void;
}) => {
  return (
    <tr className="border-b border-white/10 last:border-b-0">
      {/* 客户列 */}
      <td className="px-4 py-4 align-top">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gray-600 overflow-hidden flex-shrink-0">
            {item.user_avatar ? (
              <img src={item.user_avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm">
                {item.user_name?.charAt(0) || '?'}
              </div>
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-white">{item.user_name || '未知用户'}</p>
            <StatusBadge status={item.status} isPinned={item.is_pinned} />
          </div>
        </div>
      </td>
      {/* 发布内容列 */}
      <td className="px-4 py-4 align-top">
        <p className="text-sm font-semibold text-white">{item.title}</p>
        <p className="text-xs text-muted line-clamp-2">{item.content}</p>
      </td>
      {/* 产品标签列 */}
      <td className="px-4 py-4 align-top">
        <div className="flex flex-wrap gap-1">
          {(item.tags || []).slice(0, 2).map((tag) => (
            <span key={tag} className="pill text-[11px]">
              {tag}
            </span>
          ))}
        </div>
      </td>
      {/* 时间发布列 */}
      <td className="px-4 py-4 align-top text-sm text-muted">
        {item.created_at?.slice(0, 10)}
      </td>
      {/* 操作列 */}
      <td className="px-4 py-4 align-top">
        <div className="flex flex-nowrap items-center justify-end gap-3 text-xs font-medium">
          {item.status === 'draft' ? (
            <button
              className="text-blue-300 hover:text-white"
              onClick={() => onReview(item)}
            >
              审核
            </button>
          ) : (
            <>
              <button
                className="text-blue-300 hover:text-white"
                onClick={() => onEdit(item)}
              >
                编辑
              </button>
              {item.is_pinned ? (
                <button
                  className="text-amber-300 hover:text-white"
                  onClick={() => onUnpin(item.id)}
                >
                  取消置顶
                </button>
              ) : (
                <button
                  className="text-green-300 hover:text-white"
                  onClick={() => onPin(item.id)}
                >
                  置顶
                </button>
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  );
}, (prevProps, nextProps) => {
  return prevProps.item.id === nextProps.item.id &&
    prevProps.item.updated_at === nextProps.item.updated_at &&
    prevProps.item.status === nextProps.item.status &&
    prevProps.item.is_pinned === nextProps.item.is_pinned;
});

CaseListItem.displayName = 'CaseListItem';

const CaseRichTextEditor = ({
  initialHtml,
  initialText,
  onChange,
}: {
  initialHtml?: string | null;
  initialText: string;
  onChange: (value: { html: string; text: string }) => void;
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const quillRef = useRef<import("quill").default | null>(null);
  const onChangeRef = useRef(onChange);
  const initialHtmlRef = useRef(initialHtml || "");
  const initialTextRef = useRef(initialText || "");

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let mounted = true;
    let cleanupTextChange: (() => void) | null = null;
    const editorElement = editorRef.current;

    const init = async () => {
      if (!editorElement || quillRef.current || !mounted) return;
      const Quill = (await import("quill")).default;
      if (!mounted || !editorElement) return;

      const quill = new Quill(editorElement, {
        theme: "snow",
        placeholder: "请输入正文内容",
        modules: {
          toolbar: [["bold", "italic", "underline"], [{ list: "ordered" }, { list: "bullet" }], ["clean"]],
        },
      });

      quillRef.current = quill;

      const startHtml = initialHtmlRef.current.trim() || plainTextToHtml(initialTextRef.current);
      if (startHtml) {
        quill.clipboard.dangerouslyPasteHTML(startHtml);
      }

      const syncValue = () => {
        const html = quill.root.innerHTML;
        const text = quill
          .getText()
          .replace(/\u00a0/g, " ")
          .replace(/\n+$/g, "")
          .trim();
        onChangeRef.current({ html, text });
      };

      syncValue();
      quill.on("text-change", syncValue);
      cleanupTextChange = () => quill.off("text-change", syncValue);
    };

    void init();

    return () => {
      mounted = false;
      cleanupTextChange?.();
      quillRef.current = null;
      if (editorElement) {
        editorElement.innerHTML = "";
      }
    };
  }, []);

  return (
    <div className="case-rich-text-editor rounded-xl border bg-gray-800/50" style={{ borderColor: "var(--border)" }}>
      <div ref={editorRef} />
      <style jsx global>{`
        .case-rich-text-editor .ql-toolbar.ql-snow {
          border: 0;
          border-bottom: 1px solid var(--border);
          background: rgba(15, 23, 42, 0.45);
        }
        .case-rich-text-editor .ql-container.ql-snow {
          border: 0;
          color: #ffffff;
        }
        .case-rich-text-editor .ql-editor {
          min-height: 170px;
          font-size: 14px;
          color: #ffffff;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          word-break: break-word;
          line-height: 1.65;
          outline: none;
        }
        .case-rich-text-editor .ql-toolbar .ql-stroke {
          stroke: #e5e7eb;
        }
        .case-rich-text-editor .ql-toolbar .ql-fill {
          fill: #e5e7eb;
        }
        .case-rich-text-editor .ql-toolbar .ql-picker {
          color: #e5e7eb;
        }
        .case-rich-text-editor .ql-toolbar button:hover .ql-stroke,
        .case-rich-text-editor .ql-toolbar button.ql-active .ql-stroke {
          stroke: #60a5fa;
        }
        .case-rich-text-editor .ql-toolbar button:hover .ql-fill,
        .case-rich-text-editor .ql-toolbar button.ql-active .ql-fill {
          fill: #60a5fa;
        }
        .case-rich-text-editor .ql-toolbar .ql-picker-label:hover,
        .case-rich-text-editor .ql-toolbar .ql-picker-label.ql-active {
          color: #60a5fa;
        }
        .case-rich-text-editor .ql-editor.ql-blank::before {
          color: rgba(255, 255, 255, 0.45);
          font-style: normal;
        }
        .case-rich-text-editor .ql-editor u,
        .case-rich-text-editor .ql-editor ins {
          text-decoration-line: underline;
          text-decoration-style: wavy;
          text-decoration-color: #8b0000;
        }
        .case-rich-text-editor .ql-editor li {
          color: #ffffff;
        }
      `}</style>
    </div>
  );
};

// 案例详情弹窗组件
const CaseDetailModal = ({
  caseData,
  isNew,
  onClose,
  onSave,
  onDelete,
  saving
}: {
  caseData: CaseRecord;
  isNew: boolean;
  onClose: () => void;
  onSave: (data: CaseRecord, status: 'draft' | 'published') => void;
  onDelete: (id?: string) => void;
  saving: boolean;
}) => {
  const [form, setForm] = useState<CaseRecord>(() => ({
    ...caseData,
    content_html: caseData.content_html || "",
  }));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const uploadImage = async (file: File, folder: string = "cases") => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);
    const res = await fetch("/api/uploads/cos", {
      method: "POST",
      body: formData,
    });
    if (!res.ok) throw new Error("上传失败");
    const data = await res.json();
    return data.url as string;
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const url = await uploadImage(file, "cases");
      setForm((prev) => ({ ...prev, images: [...(prev.images || []), url] }));
    } catch (err) {
      console.error(err);
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setUploadingAvatar(true);
      const url = await uploadImage(file, "avatars");
      setForm((prev) => ({ ...prev, user_avatar: url }));
    } catch (err) {
      console.error(err);
    } finally {
      setUploadingAvatar(false);
      event.target.value = "";
    }
  };

  const removeImage = (idx: number) => {
    setForm((prev) => ({ ...prev, images: prev.images.filter((_, i) => i !== idx) }));
  };

  const moveImage = (from: number, to: number) => {
    if (from === to) return;

    setForm((prev) => {
      const nextImages = [...(prev.images || [])];
      const [moved] = nextImages.splice(from, 1);
      nextImages.splice(to, 0, moved);
      return { ...prev, images: nextImages };
    });
  };

  const handleImageDragStart = (idx: number) => {
    setDragIndex(idx);
    setDragOverIndex(idx);
  };

  const handleImageDrop = (targetIndex: number) => {
    if (dragIndex === null) return;
    moveImage(dragIndex, targetIndex);
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleImageDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4 rounded-2xl bg-surface p-6 shadow-lg">
        {/* 头部 */}
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">案例详情</h3>
          <button
            className="text-muted hover:text-white text-xl"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {/* 客户信息 */}
        <div className="p-4 rounded-xl bg-gray-800/30 border border-white/10">
          <label className="block text-sm text-muted mb-3">客户信息</label>
          <div className="flex items-center gap-4">
            {/* 头像 */}
            <div className="relative">
              <div
                className="w-16 h-16 rounded-full bg-gray-600 overflow-hidden cursor-pointer hover:opacity-80 transition-opacity"
                onClick={() => avatarInputRef.current?.click()}
              >
                {form.user_avatar ? (
                  <img src={form.user_avatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400 text-xl">
                    {form.user_name?.charAt(0) || '?'}
                  </div>
                )}
                {uploadingAvatar && (
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                    <span className="text-white text-xs">...</span>
                  </div>
                )}
              </div>
              <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-white text-xs cursor-pointer hover:bg-blue-400"
                onClick={() => avatarInputRef.current?.click()}>
                ✎
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                className="hidden"
                onChange={handleAvatarChange}
                accept="image/*"
              />
            </div>
            {/* 用户名 */}
            <div className="flex-1">
              <label className="block text-xs text-muted mb-1">用户名</label>
              <input
                className="w-full rounded-lg border px-3 py-2 text-sm text-white bg-gray-800/50"
                style={{ borderColor: "var(--border)" }}
                placeholder="请输入用户名"
                value={form.user_name || ''}
                onChange={(e) => setForm((prev) => ({ ...prev, user_name: e.target.value }))}
              />
            </div>
          </div>
        </div>

        {/* 标题 */}
        <div>
          <label className="block text-sm text-muted mb-2">标题</label>
          <input
            className="w-full rounded-xl border px-3 py-3 text-sm text-white bg-gray-800/50"
            style={{ borderColor: "var(--border)" }}
            placeholder="请输入标题"
            value={form.title}
            onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
          />
        </div>

        {/* 正文 */}
        <div>
          <label className="block text-sm text-muted mb-2">正文</label>
          <CaseRichTextEditor
            initialHtml={form.content_html}
            initialText={form.content}
            onChange={({ html, text }) =>
              setForm((prev) => {
                if (prev.content === text && (prev.content_html || "") === html) {
                  return prev;
                }
                return {
                  ...prev,
                  content: text,
                  content_html: html,
                };
              })
            }
          />
        </div>

        {/* 图片 */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label className="block text-sm text-muted">图片</label>
            <span className="text-xs text-muted">拖拽图片可调整顺序</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {(form.images || []).map((img, idx) => (
              <div
                key={`${img}-${idx}`}
                className={`relative h-20 w-20 overflow-hidden rounded-lg bg-gray-700 transition-all ${
                  dragIndex === idx ? "scale-95 opacity-60 ring-2 ring-blue-400/60" : ""
                } ${
                  dragOverIndex === idx && dragIndex !== idx ? "ring-2 ring-blue-400 border border-blue-400/60" : ""
                }`}
                draggable
                onDragStart={() => handleImageDragStart(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverIndex !== idx) {
                    setDragOverIndex(idx);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleImageDrop(idx);
                }}
                onDragEnd={handleImageDragEnd}
              >
                <img src={img} alt="" className="w-full h-full object-cover" />
                <div className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white cursor-grab active:cursor-grabbing">
                  ⋮⋮
                </div>
                <button
                  className="absolute right-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white hover:bg-red-500"
                  type="button"
                  onClick={() => removeImage(idx)}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              className="h-20 w-20 rounded-lg border-2 border-dashed border-gray-600 flex items-center justify-center text-gray-400 hover:border-gray-400 hover:text-gray-300"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? '...' : '+'}
            </button>
          </div>
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} accept="image/*" />
        </div>

        {/* 产品标签 */}
        <ProductTagsSection
          selectedTag={(form.tags || [])[0] || ''}
          onSelectTag={(tag) => setForm((prev) => ({ ...prev, tags: tag ? [tag] : [] }))}
        />

        {/* 底部按钮 */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
          {!isNew && (
            <button
              className="text-rose-300 hover:text-rose-100 text-sm mr-auto"
              onClick={() => onDelete(form.id)}
            >
              删除
            </button>
          )}
          <button
            className="px-6 py-2.5 rounded-xl text-sm font-medium bg-gray-600 hover:bg-gray-500 text-white disabled:opacity-60"
            onClick={() => onSave(form, 'draft')}
            disabled={saving}
          >
            仅保存
          </button>
          <button
            className="px-6 py-2.5 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-60"
            onClick={() => onSave(form, 'published')}
            disabled={saving}
          >
            {saving ? '保存中...' : '审核通过'}
          </button>
        </div>
      </div>
    </div>
  );
};

export function CasesManager() {
  const [list, setList] = useState<CaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingCase, setEditingCase] = useState<CaseRecord | null>(null);
  const [isNewCase, setIsNewCase] = useState(false);

  // 分页
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cases/list");
      if (!res.ok) throw new Error("获取列表失败");
      const data = await res.json();
      setList(data?.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const saveCase = useCallback(async (caseData: CaseRecord, status: 'draft' | 'published') => {
    setSaving(true);
    setError(null);
    try {
      const path = caseData.id ? `/api/cases/update/${caseData.id}` : "/api/cases/create";
      const payload = {
        title: caseData.title,
        content: caseData.content,
        content_html: caseData.content_html || null,
        images: caseData.images || [],
        tags: caseData.tags || [],
        related_products: caseData.related_products || [],
        user_name: caseData.user_name || '',
        user_avatar: caseData.user_avatar || '',
        status: status,
        rejection_reason: null,
      };
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const responsePayload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof responsePayload?.error === "string" ? responsePayload.error : "保存失败";
        throw new Error(message);
      }
      if (typeof responsePayload?.warning === "string") {
        setError(responsePayload.warning);
      }
      setEditingCase(null);
      setIsNewCase(false);
      await fetchList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }, [fetchList]);

  const deleteCaseItem = useCallback(async (id?: string) => {
    if (!id) return;
    if (!confirm("确认删除该案例？")) return;
    try {
      const res = await fetch(`/api/cases/delete/${id}`, { method: "POST" });
      if (!res.ok) throw new Error("删除失败");
      setEditingCase(null);
      await fetchList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    }
  }, [fetchList]);

  const pinCaseItem = useCallback(async (id?: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/cases/pin/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: 'pin' }),
      });
      if (!res.ok) throw new Error("置顶失败");
      await fetchList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "置顶失败");
    }
  }, [fetchList]);

  const unpinCaseItem = useCallback(async (id?: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/cases/pin/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: 'unpin' }),
      });
      if (!res.ok) throw new Error("取消置顶失败");
      await fetchList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "取消置顶失败");
    }
  }, [fetchList]);

  const handleReview = useCallback((item: CaseRecord) => {
    setEditingCase(item);
    setIsNewCase(false);
  }, []);

  const handleEdit = useCallback((item: CaseRecord) => {
    setEditingCase(item);
    setIsNewCase(false);
  }, []);

  const handleNewCase = useCallback(() => {
    setEditingCase(emptyCase);
    setIsNewCase(true);
  }, []);

  // 分页数据
  const totalPages = Math.ceil(list.length / pageSize);
  const paginatedList = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return list.slice(start, start + pageSize);
  }, [list, currentPage, pageSize]);

  return (
    <div className="space-y-4">
      {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">{error}</div>}

      <div className="glass-panel shadow-border p-5">
        {/* 头部 */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">全部案例</h2>
          <button
            className="btn-primary px-4 py-2 text-sm font-medium"
            onClick={handleNewCase}
          >
            +新增案例
          </button>
        </div>

        {/* 表格 */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 border-b border-white/10 font-medium w-[180px]">客户</th>
                <th className="px-4 py-3 border-b border-white/10 font-medium">发布内容</th>
                <th className="px-4 py-3 border-b border-white/10 font-medium w-[150px]">产品标签</th>
                <th className="px-4 py-3 border-b border-white/10 font-medium w-[100px]">时间发布</th>
                <th className="px-4 py-3 border-b border-white/10 text-right font-medium w-[120px]">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted">加载中...</td>
                </tr>
              ) : paginatedList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted">暂无案例</td>
                </tr>
              ) : (
                paginatedList.map((item) => (
                  <CaseListItem
                    key={item.id}
                    item={item}
                    onReview={handleReview}
                    onEdit={handleEdit}
                    onPin={pinCaseItem}
                    onUnpin={unpinCaseItem}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 分页 */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-4">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                className={`w-8 h-8 rounded text-sm ${page === currentPage
                  ? 'bg-white/20 text-white'
                  : 'text-muted hover:text-white'
                  }`}
                onClick={() => setCurrentPage(page)}
              >
                {page}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 详情弹窗 */}
      {editingCase && (
        <CaseDetailModal
          caseData={editingCase}
          isNew={isNewCase}
          onClose={() => { setEditingCase(null); setIsNewCase(false); }}
          onSave={saveCase}
          onDelete={deleteCaseItem}
          saving={saving}
        />
      )}
    </div>
  );
}
