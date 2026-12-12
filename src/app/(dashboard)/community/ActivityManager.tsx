"use client";

/**
 * 活动管理组件
 * 用于创建、编辑、删除和管理社区活动
 * 集成了Quill富文本编辑器，支持活动详情的编辑、自动保存和预览
 */

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { Activity } from "@/lib/services/community";
import {
  Calendar,
  MapPin,
  Edit2,
  Trash2,
  RotateCcw,
  Plus,
  Image as ImageIcon
} from "lucide-react";
// 确保Quill只在客户端导入
import "quill/dist/quill.snow.css";
// 使用any类型避免TypeScript编译错误
let Quill: any;
import DOMPurify from "dompurify";

const emptyForm: Activity = {
  title: "",
  cover_url: "",
  start_at: "",
  end_at: "",
  location: "",
  status: "draft",
};

// 定义活动详情类型
interface CommunityDetail {
  id?: number;
  activite_id?: string;
  html: string;
  delta: string;
  created_at?: string;
  update_at?: string;
}

export function ActivityManager() {
  const [form, setForm] = useState<Activity>(emptyForm);
  const [list, setList] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // 移除旧的error状态，使用统一的toast提示系统
  // const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragIndex = useRef<number | null>(null);
  const ordering = useRef(false);
  
  // Quill编辑器相关状态
  const [communityDetail, setCommunityDetail] = useState<CommunityDetail>({
    html: '',
    delta: ''
  });
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const editorRef = useRef<HTMLDivElement | null>(null);
  const quillRef = useRef<any | null>(null);
  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [isEditorVisible, setIsEditorVisible] = useState<boolean>(false);
  const [isSavingDetail, setIsSavingDetail] = useState<boolean>(false);
  const [lastSaved, setLastSaved] = useState<string>('');
  const [autoSaveCountdown, setAutoSaveCountdown] = useState<number>(60);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  const [showAddButton, setShowAddButton] = useState<boolean>(false);
  // 统一提示弹窗状态
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState<boolean>(false);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  // 自动保存优化：使用Ref跟踪初始内容，避免闭包问题
  const initialContentRef = useRef<{ html: string; delta: string } | null>(null);

  const fetchList = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/activity/list");
      if (!res.ok) throw new Error("获取列表失败");
      const data = await res.json();
      setList(data?.data || []);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "加载失败";
      showToast(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, []);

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
      // 处理新建活动的情况，计算排序序号
      // Editing a title must not restore the order from when the form opened.
      let submitForm = { ...form };
      delete submitForm.sort_number;
      if (!form.id) {
        // 计算新活动的排序序号：现有活动序号最大值加一
        const maxSortNumber = list.length > 0 ? Math.max(...list.map(item => item.sort_number || 0)) : 0;
        const newSortNumber = maxSortNumber + 1;
        
        // 添加排序序号到form数据中
        submitForm = { ...form, sort_number: newSortNumber };
      }
      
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
        // 获取活动详情
        fetchCommunityDetail(createdActivity.id);
        // 显示成功弹窗
        setShowSuccessModal(true);
      }
      
      // 刷新活动列表
      await fetchList();
      
      // 显示成功提示
      showToast("保存成功", 'success');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "保存失败";
      showToast(errorMessage, 'error');
    } finally {
      setSaving(false);
    }
  };
  
  // 监听表单变化，当活动ID变化时重新获取活动详情
  useEffect(() => {
    if (form.id) {
      fetchCommunityDetail(form.id);
    }
  }, [form.id]);
  
  // 当编辑器可见时初始化Quill编辑器
  useEffect(() => {
    if (isEditorVisible) {
      // 延迟初始化，确保DOM已渲染
      const timer = setTimeout(async () => {
        await initQuillEditor();
      }, 100);
      
      return () => {
        clearTimeout(timer);
      };
    } else {
      // 编辑器不可见时，销毁Quill实例
      if (quillRef.current) {
        quillRef.current = null;
        if (editorRef.current) {
          editorRef.current.innerHTML = '';
        }
      }
      
      // 清除自动保存定时器
      if (saveTimerRef.current) {
        clearInterval(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    }
  }, [isEditorVisible]);
  

  
  // 组件卸载时清除定时器
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearInterval(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, []);
  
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
  
  // 统一显示提示弹窗的函数
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMessage(message);
    setToastType(type);
    setToastVisible(true);
  };
  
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
  
  // 创建Shadow DOM容器的ref
  const previewRef = useRef<HTMLDivElement | null>(null);
  const shadowRootRef = useRef<ShadowRoot | null>(null);
  
  // 客户端调试：检查previewHtml的变化和DOMPurify处理结果
  useEffect(() => {
    if (typeof window !== 'undefined' && previewHtml) {
      console.log('=== 客户端调试信息 ===');
      console.log('预览HTML原始内容:', previewHtml);
      
      try {
        const sanitizedHtml = DOMPurify.sanitize(previewHtml, {
          ALLOWED_TAGS: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'img', 'video', 'audio', 'a', 'blockquote', 'pre', 'code', 'span', 'div', 'br', 'hr', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'sup', 'sub', 'del', 'ins', 'mark', 'small', 'i', 'b', 'textarea', 'iframe', 'section', 'article', 'header', 'footer', 'nav', 'figure', 'figcaption', 'picture', 'source'],
          ALLOWED_ATTR: ['href', 'src', 'alt', 'width', 'height', 'style', 'class', 'target', 'controls', 'autoplay', 'loop', 'muted', 'title', 'align', 'valign', 'colspan', 'rowspan', 'loading', 'decoding', 'sizes', 'srcset'],
          FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onmouseout', 'onkeydown', 'onkeyup', 'onkeypress', 'onfocus', 'onblur', 'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect', 'onfocusin', 'onfocusout'],
          ALLOW_DATA_ATTR: true,
          KEEP_CONTENT: true,
          ALLOW_UNKNOWN_PROTOCOLS: false
        });
        console.log('DOMPurify处理后的HTML:', sanitizedHtml);
        console.log('HTML标签结构:', sanitizedHtml.match(/<([a-z][a-z0-9]*)[^>]*>/gi) || []);
      } catch (error) {
        console.error('DOMPurify处理失败:', error);
      }
    }
  }, [previewHtml]);
  
  // 实现Shadow DOM样式隔离
  useEffect(() => {
    // 确保只在客户端执行
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && previewRef.current) {
      // 清空现有的Shadow DOM内容
      if (shadowRootRef.current) {
        shadowRootRef.current.innerHTML = '';
      }
      
      try {
        // 获取或创建Shadow DOM
        let shadowRoot = previewRef.current.shadowRoot;
        if (!shadowRoot) {
          shadowRoot = previewRef.current.attachShadow({ mode: 'open' });
        }
        shadowRootRef.current = shadowRoot;
        
        // 添加样式到Shadow DOM
        const style = document.createElement('style');
        style.textContent = `
          /* 完整的样式重置，确保预览内容不受外部样式影响 */
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          
          /* 确保预览容器可见 */
          .preview-container {
            width: 100%;
            height: 100%;
            background-color: #ffffff;
            color: #333333;
            overflow: auto;
          }
          
          .preview-content {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            font-size: 14px;
            line-height: 1.5;
            color: #333333;
            background-color: #ffffff;
            white-space: pre-wrap;
            word-wrap: break-word;
            padding: 1em;
            min-height: 200px;
          }
          
          /* 标题样式 */
          .preview-content h1 {
            font-size: 2.5em;
            font-weight: bold;
            margin: 1.5em 0 0.5em 0;
            color: #1a1a1a;
            display: block;
          }
          
          .preview-content h2 {
            font-size: 2em;
            font-weight: bold;
            margin: 1.5em 0 0.5em 0;
            color: #1a1a1a;
            display: block;
          }
          
          .preview-content h3 {
            font-size: 1.5em;
            font-weight: bold;
            margin: 1.5em 0 0.5em 0;
            color: #1a1a1a;
            display: block;
          }
          
          /* 段落样式 */
          .preview-content p {
            margin: 1em 0;
            line-height: 1.6;
            display: block;
          }
          
          /* 有序列表样式 - 与Quill编辑器保持一致 */
          .preview-content ol {
            margin: 0.5em 0;
            padding-left: 2em;
            list-style-type: decimal;
            display: block;
          }
          
          /* 无序列表样式 - 与Quill编辑器保持一致 */
          .preview-content ul {
            margin: 0.5em 0;
            padding-left: 2em;
            list-style-type: disc;
            display: block;
          }
          
          /* 列表项样式 - 与Quill编辑器保持一致 */
          .preview-content li {
            margin: 0;
            line-height: 1.6;
            display: list-item;
          }
          
          /* 嵌套列表样式 - 与Quill编辑器保持一致 */
          .preview-content ol ol,
          .preview-content ul ol,
          .preview-content ol ul,
          .preview-content ul ul {
            margin: 0;
            padding-left: 2em;
          }
          
          /* 图片样式 */
          .preview-content img {
            max-width: 100%;
            height: auto;
            margin: 1.5em 0;
            border-radius: 0.5rem;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
            display: block;
          }
          
          /* 空内容样式 */
          .empty-preview {
            display: flex;
            justify-content: center;
            align-items: center;
            height: 200px;
            color: #999999;
            font-size: 14px;
          }
        `;
        
        shadowRoot.appendChild(style);
        
        // 创建预览容器
        const previewContainer = document.createElement('div');
        previewContainer.className = 'preview-container';
        shadowRoot.appendChild(previewContainer);
        
        // 初始更新
        const updateShadowContent = () => {
          if (shadowRootRef.current && typeof document !== 'undefined') {
            // 查找预览容器
            const previewContainer = shadowRootRef.current.querySelector('.preview-container');
            if (previewContainer) {
              // 清除旧内容
              const oldContent = previewContainer.querySelector('.preview-content');
              if (oldContent) {
                oldContent.remove();
              }
              
              // 清除旧的空内容提示
              const oldEmptyContent = previewContainer.querySelector('.empty-preview');
              if (oldEmptyContent) {
                oldEmptyContent.remove();
              }
              
              // 检查预览内容是否为空
              if (!previewHtml || previewHtml.trim() === '') {
                // 显示空内容提示
                const emptyContainer = document.createElement('div');
                emptyContainer.className = 'empty-preview';
                emptyContainer.textContent = '预览区域为空，请在左侧编辑器中输入内容';
                previewContainer.appendChild(emptyContainer);
              } else {
                // 处理非空内容
                const sanitizedHtml = DOMPurify.sanitize(previewHtml || '', {
                  ALLOWED_TAGS: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'img', 'video', 'audio', 'a', 'blockquote', 'pre', 'code', 'span', 'div', 'br', 'hr', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'sup', 'sub', 'del', 'ins', 'mark', 'small', 'i', 'b'],
                  ALLOWED_ATTR: ['href', 'src', 'alt', 'width', 'height', 'style', 'class', 'target', 'controls', 'autoplay', 'loop', 'muted', 'title'],
                  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onmouseout', 'onkeydown', 'onkeyup', 'onkeypress', 'onfocus', 'onblur', 'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect', 'onfocusin', 'onfocusout'],
                  ALLOW_DATA_ATTR: true,
                  KEEP_CONTENT: true,
                  ALLOW_UNKNOWN_PROTOCOLS: false
                });
                
                // 创建内容容器
                const contentContainer = document.createElement('div');
                contentContainer.className = 'preview-content';
                contentContainer.innerHTML = sanitizedHtml;
                
                // 添加新内容
                previewContainer.appendChild(contentContainer);
              }
            }
          }
        };
        
        // 初始更新
        updateShadowContent();
        
        // 保存清理函数
        return () => {
          if (previewRef.current?.shadowRoot) {
            previewRef.current.shadowRoot.innerHTML = '';
            shadowRootRef.current = null;
          }
        };
      } catch (error) {
        console.error('创建Shadow DOM失败:', error);
      }
    }
  }, []);
  
  // 当previewHtml变化时，更新Shadow DOM内容
  useEffect(() => {
    // 确保只在客户端执行
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      // 如果Shadow DOM不存在，先创建
      if (!shadowRootRef.current && previewRef.current) {
        try {
          // 创建Shadow DOM
          const shadowRoot = previewRef.current.attachShadow({ mode: 'open' });
          shadowRootRef.current = shadowRoot;
          
          // 添加样式到Shadow DOM
          const style = document.createElement('style');
          style.textContent = `
            /* 完整的样式重置，确保预览内容不受外部样式影响 */
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            
            /* 确保预览容器可见 */
            .preview-container {
              width: 100%;
              height: 100%;
              background-color: #ffffff;
              color: #333333;
              overflow: auto;
            }
            
            .preview-content {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              font-size: 14px;
              line-height: 1.5;
              color: #333333;
              background-color: #ffffff;
              white-space: pre-wrap;
              word-wrap: break-word;
              padding: 1em;
              min-height: 200px;
            }
            
            /* 标题样式 */
            .preview-content h1 {
              font-size: 2.5em;
              font-weight: bold;
              margin: 1.5em 0 0.5em 0;
              color: #1a1a1a;
              display: block;
            }
            
            .preview-content h2 {
              font-size: 2em;
              font-weight: bold;
              margin: 1.5em 0 0.5em 0;
              color: #1a1a1a;
              display: block;
            }
            
            .preview-content h3 {
              font-size: 1.5em;
              font-weight: bold;
              margin: 1.5em 0 0.5em 0;
              color: #1a1a1a;
              display: block;
            }
            
            .preview-content h4 {
              font-size: 1.25em;
              font-weight: bold;
              margin: 1.5em 0 0.5em 0;
              color: #1a1a1a;
              display: block;
            }
            
            .preview-content h5 {
              font-size: 1.1em;
              font-weight: bold;
              margin: 1.5em 0 0.5em 0;
              color: #1a1a1a;
              display: block;
            }
            
            .preview-content h6 {
              font-size: 1em;
              font-weight: bold;
              margin: 1.5em 0 0.5em 0;
              color: #1a1a1a;
              display: block;
            }
            
            /* 段落样式 */
            .preview-content p {
              font-size: 14px;
              line-height: 1.6;
              margin: 1em 0;
              color: #333333;
              display: block;
            }
            
            /* 有序列表样式 - 与Quill编辑器保持一致 */
            .preview-content ol {
              margin: 0.5em 0;
              padding-left: 2em;
              list-style-type: decimal;
              display: block;
            }
            
            /* 无序列表样式 - 与Quill编辑器保持一致 */
            .preview-content ul {
              margin: 0.5em 0;
              padding-left: 2em;
              list-style-type: disc;
              display: block;
            }
            
            /* 列表项样式 - 与Quill编辑器保持一致 */
            .preview-content li {
              margin: 0;
              line-height: 1.6;
              display: list-item;
            }
            
            /* 嵌套列表样式 - 与Quill编辑器保持一致 */
            .preview-content ol ol,
            .preview-content ul ol,
            .preview-content ol ul,
            .preview-content ul ul {
              margin: 0;
              padding-left: 2em;
            }
            
            /* 图片样式 */
            .preview-content img {
              max-width: 100%;
              height: auto;
              margin: 1.5em 0;
              border-radius: 0.5rem;
              box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
              display: block;
            }
            
            /* 统一文本样式 */
            .preview-content strong,
            .preview-content b {
              font-weight: bold;
            }
            
            .preview-content em,
            .preview-content i {
              font-style: italic;
            }
            
            .preview-content u {
              text-decoration: underline;
            }
            
            .preview-content s {
              text-decoration: line-through;
            }
            
            /* 空内容样式 */
            .empty-preview {
              display: flex;
              justify-content: center;
              align-items: center;
              height: 200px;
              color: #999999;
              font-size: 14px;
            }
          `;
          
          shadowRoot.appendChild(style);
          
          // 创建预览容器
          const previewContainer = document.createElement('div');
          previewContainer.className = 'preview-container';
          shadowRoot.appendChild(previewContainer);
        } catch (error) {
          console.error('创建Shadow DOM失败:', error);
          return;
        }
      }
      
      // 现在更新Shadow DOM内容
      if (shadowRootRef.current) {
        // 查找预览容器
        const previewContainer = shadowRootRef.current.querySelector('.preview-container');
        if (previewContainer) {
          // 清除旧内容
          const oldContent = previewContainer.querySelector('.preview-content');
          if (oldContent) {
            oldContent.remove();
          }
          
          // 清除旧的空内容提示
          const oldEmptyContent = previewContainer.querySelector('.empty-preview');
          if (oldEmptyContent) {
            oldEmptyContent.remove();
          }
          
          // 检查预览内容是否为空
          if (!previewHtml || previewHtml.trim() === '') {
            // 显示空内容提示
            const emptyContainer = document.createElement('div');
            emptyContainer.className = 'empty-preview';
            emptyContainer.textContent = '预览区域为空，请在左侧编辑器中输入内容';
            previewContainer.appendChild(emptyContainer);
          } else {
            // 处理非空内容
            const sanitizedHtml = DOMPurify.sanitize(previewHtml || '', {
              ALLOWED_TAGS: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'img', 'video', 'audio', 'a', 'blockquote', 'pre', 'code', 'span', 'div', 'br', 'hr', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'sup', 'sub', 'del', 'ins', 'mark', 'small', 'i', 'b'],
              ALLOWED_ATTR: ['href', 'src', 'alt', 'width', 'height', 'style', 'class', 'target', 'controls', 'autoplay', 'loop', 'muted', 'title'],
              FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onmouseout', 'onkeydown', 'onkeyup', 'onkeypress', 'onfocus', 'onblur', 'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect', 'onfocusin', 'onfocusout'],
              ALLOW_DATA_ATTR: true,
              KEEP_CONTENT: true,
              ALLOW_UNKNOWN_PROTOCOLS: false
            });
            
            // 创建内容容器
            const contentContainer = document.createElement('div');
            contentContainer.className = 'preview-content';
            contentContainer.innerHTML = sanitizedHtml;
            
            // 添加新内容
            previewContainer.appendChild(contentContainer);
          }
        }
      }
    }
  }, [previewHtml]);

  const handleDelete = async (id?: string) => {
    if (!id) return;
    if (saving || ordering.current || !confirm("确认删除该活动？")) return;
    try {
      const res = await fetch(`/api/activity/delete/${id}`, { method: "POST" });
      if (!res.ok) throw new Error("删除失败");
      await fetchList();
      // 显示删除成功提示
      showToast("删除成功", 'success');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "删除失败";
      showToast(errorMessage, 'error');
    }
  };

  // 初始化Quill编辑器
  const initQuillEditor = async () => {
    // 确保在客户端执行
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      console.error('初始化Quill编辑器失败: 只能在客户端执行');
      return;
    }
    
    if (!editorRef.current) {
      console.error('初始化Quill编辑器失败: editorRef.current不存在');
      return;
    }
    
    // 添加状态保护，避免重复初始化
    if (quillRef.current) {
      console.log('Quill编辑器已存在，跳过初始化');
      return;
    }
    
    console.log('开始初始化Quill编辑器，当前delta:', communityDetail.delta ? '存在' : '不存在');
    
    // 配置中文工具栏
    const toolbarOptions = [
      ['bold', 'italic', 'underline', 'strike'],        // 加粗、斜体、下划线、删除线
      [{ 'color': [] }, { 'background': [] }],          // 文字颜色、背景颜色
      ['clean'],                                        // 清除格式
      [{ 'list': 'ordered'}],     // 有序列表、无序列表
      //['blockquote', 'code-block'],                     // 引用、代码块
      //[{ 'indent': '-1'}, { 'indent': '+1' }],          // 减少缩进、增加缩进
      //[{ 'align': [] }],                                // 对齐方式
      //[{ 'header': [1, 2, 3, 4, 5, 6, false] }],        // 标题级别
      [{ 'header': 1 }, { 'header': 2 }, { 'header': 3 }, { 'header': 4 }, { 'header': 5 }, { 'header': 6 }],               // 标题1、标题2、标题3
      //[{ 'script': 'sub'}, { 'script': 'super' }],      // 下标、上标
      //[{ 'direction': 'rtl' }],                         // 文字方向
      //[{ 'size': ['small', false, 'large', 'huge'] }],  // 字体大小
      //[{ 'font': [] }],                                 // 字体
      ['image']                                // 图片、视频, 'video'
    ];
    
    try {
      // 动态导入Quill，确保只在客户端执行
      const Quill = (await import('quill')).default;
      
      // 创建Quill实例
      const quill = new Quill(editorRef.current, {
        theme: 'snow',
        placeholder: '请输入活动详情...',
        modules: {
          toolbar: {
            container: toolbarOptions,
            handlers: {
              image: handleImageUpload,
              video: handleVideoUpload
            }
          },
          heading: {
            mapped: true // 使用标准h1-h6标签而非header属性
          }
        }
      });
      
      quillRef.current = quill;
      console.log('Quill编辑器实例创建成功');
      
      // 设置初始内容，确保delta有效
      if (communityDetail.delta) {
        try {
          const delta = JSON.parse(communityDetail.delta);
          // 验证delta是有效的Quill delta格式
          if (Array.isArray(delta.ops)) {
            quill.setContents(delta);
            console.log('编辑器初始内容设置成功');
          } else {
            console.warn('delta格式无效，跳过初始内容设置');
          }
        } catch (parseError) {
          console.error('解析delta失败，跳过初始内容设置:', parseError);
        }
      }
      
      // 监听内容变化，更新预览
      quill.on('text-change', () => {
        const html = quill.root.innerHTML;
        const delta = JSON.stringify(quill.getContents());
        
        // 添加调试代码，查看Quill生成的HTML结构
        console.log('Quill生成的HTML:', html);
        console.log('Delta内容:', delta);
        
        setCommunityDetail(prev => ({
          ...prev,
          html,
          delta
        }));
        setPreviewHtml(html);
        
        // 调试预览HTML的处理
        const sanitizedHtml = DOMPurify.sanitize(html, {
          ALLOWED_TAGS: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'img', 'video', 'audio', 'a', 'blockquote', 'pre', 'code', 'span', 'div', 'br', 'hr', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'sup', 'sub', 'del', 'ins', 'mark', 'small', 'i', 'b', 'textarea', 'iframe', 'section', 'article', 'header', 'footer', 'nav', 'figure', 'figcaption', 'picture', 'source'],
          ALLOWED_ATTR: ['href', 'src', 'alt', 'width', 'height', 'style', 'class', 'target', 'controls', 'autoplay', 'loop', 'muted', 'title', 'align', 'valign', 'colspan', 'rowspan', 'loading', 'decoding', 'sizes', 'srcset'],
          FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onmouseout', 'onkeydown', 'onkeyup', 'onkeypress', 'onfocus', 'onblur', 'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect', 'onfocusin', 'onfocusout'],
          ALLOW_DATA_ATTR: true,
          KEEP_CONTENT: true,
          ALLOW_UNKNOWN_PROTOCOLS: false
        });
        console.log('Quill生成的HTML经过DOMPurify处理后:', sanitizedHtml);
        
        // 比较当前内容与初始内容，只有内容不同时才触发自动保存
        const initialContent = initialContentRef.current;
        if (initialContent) {
          // 内容不同，触发自动保存
          if (html !== initialContent.html || delta !== initialContent.delta) {
            console.log('内容发生变化，重置自动保存定时器');
            resetAutoSaveTimer();
          } else {
            console.log('内容未变化，跳过自动保存定时器重置');
          }
        } else {
          // 没有初始内容，直接触发自动保存
          console.log('没有初始内容，重置自动保存定时器');
          resetAutoSaveTimer();
        }
      });
      
      console.log('Quill编辑器初始化完成');
    } catch (error) {
      console.error('初始化Quill编辑器失败:', error);
      // 清理资源
      quillRef.current = null;
      if (editorRef.current) {
        editorRef.current.innerHTML = '';
      }
    }
  };
  
  // 图片上传处理
  const handleImageUpload = () => {
    // 确保在客户端执行
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      console.error('图片上传只能在客户端执行');
      return;
    }
    
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click();
    
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      
      try {
        // 使用现有的上传封面逻辑
        const url = await uploadCover(file);
        
        // 将图片插入到编辑器中
        if (quillRef.current) {
          const range = quillRef.current.getSelection(true);
          quillRef.current.insertEmbed(range.index, 'image', url);
        }
      } catch (err) {
        console.error('图片上传失败:', err);
        const errorMessage = err instanceof Error ? err.message : '图片上传失败';
        showToast(errorMessage, 'error');
      }
    };
  };
  
  // 视频上传处理
  const handleVideoUpload = () => {
    // 确保在客户端执行
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      console.error('视频上传只能在客户端执行');
      return;
    }
    
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'video/*');
    input.click();
    
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      
      try {
        // 使用现有的上传封面逻辑
        const url = await uploadCover(file);
        
        // 将视频插入到编辑器中
        if (quillRef.current) {
          const range = quillRef.current.getSelection(true);
          quillRef.current.insertEmbed(range.index, 'video', url);
        }
      } catch (err) {
        console.error('视频上传失败:', err);
        const errorMessage = err instanceof Error ? err.message : '视频上传失败';
        showToast(errorMessage, 'error');
      }
    };
  };
  
  // 获取活动详情
  const fetchCommunityDetail = async (activityId: string) => {
    if (!activityId) {
      console.error('获取活动详情失败: 缺少活动ID');
      return;
    }
    
    setIsLoadingDetail(true);
    
    try {
      console.log(`开始获取活动详情，活动ID: ${activityId}`);
      const res = await fetch(`/api/activity/community/${activityId}`);
      
      if (!res.ok) {
        const errorText = await res.text();
        console.error(`获取活动详情失败: HTTP ${res.status} ${res.statusText}`, errorText);
        throw new Error(`获取活动详情失败: ${res.statusText}`);
      }
      
      const data = await res.json();
      console.log(`获取活动详情成功，原始数据:`, data);
      
      // 确保data是有效的对象
      if (typeof data === 'object' && data !== null) {
        // 提取有效的html和delta数据，确保数据格式正确
        const newHtml = data.html || '';
        const newDelta = data.delta || '';
        
        console.log(`处理活动详情数据: html=${newHtml ? '存在' : '不存在'}, delta=${newDelta ? '存在' : '不存在'}`);
        
        // 更新活动详情状态
      setCommunityDetail({
        html: newHtml,
        delta: newDelta
      });
      setPreviewHtml(newHtml);
      
      // 保存初始内容到Ref，用于后续比较用户是否编辑了内容
      initialContentRef.current = { html: newHtml, delta: newDelta };
      console.log('活动详情状态已更新，初始内容已保存');
      console.log('原始HTML内容:', newHtml);
      console.log('初始内容已保存到Ref:', initialContentRef.current);
      console.log('处理后的HTML内容:', DOMPurify.sanitize(newHtml, {
        ALLOWED_TAGS: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'img', 'video', 'audio', 'a', 'blockquote', 'pre', 'code', 'span', 'div', 'br', 'hr', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'sup', 'sub', 'del', 'ins', 'mark', 'small', 'i', 'b', 'textarea', 'iframe', 'section', 'article', 'header', 'footer', 'nav', 'figure', 'figcaption', 'picture', 'source'],
        ALLOWED_ATTR: ['href', 'src', 'alt', 'width', 'height', 'style', 'class', 'target', 'controls', 'autoplay', 'loop', 'muted', 'title', 'align', 'valign', 'colspan', 'rowspan', 'loading', 'decoding', 'sizes', 'srcset'],
        FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onmouseout', 'onkeydown', 'onkeyup', 'onkeypress', 'onfocus', 'onblur', 'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect', 'onfocusin', 'onfocusout'],
        ALLOW_DATA_ATTR: true,
        KEEP_CONTENT: true,
        ALLOW_UNKNOWN_PROTOCOLS: false
      }));
        
        // 如果编辑器已初始化，确保内容正确更新
        if (quillRef.current) {
          console.log('编辑器已初始化，开始更新内容');
          if (newDelta) {
            try {
              const parsedDelta = JSON.parse(newDelta);
              if (Array.isArray(parsedDelta.ops)) {
                quillRef.current.setContents(parsedDelta);
                console.log('编辑器内容已更新为delta数据');
              } else {
                console.warn('delta格式无效，使用html内容更新');
                quillRef.current.root.innerHTML = newHtml;
              }
            } catch (parseError) {
              console.error('解析delta失败，使用html内容更新:', parseError);
              quillRef.current.root.innerHTML = newHtml;
            }
          } else if (newHtml) {
            console.log('delta不存在，使用html内容更新');
            quillRef.current.root.innerHTML = newHtml;
          } else {
            console.log('html和delta都不存在，清空编辑器内容');
            quillRef.current.setText('');
          }
        }
      } else {
        // 如果data不是有效的对象，使用默认值
        console.error('获取活动详情失败: 无效的数据格式', data);
        const defaultHtml = '';
        const defaultDelta = '';
        
        // 更新活动详情状态为默认值
        setCommunityDetail({
          html: defaultHtml,
          delta: defaultDelta
        });
        setPreviewHtml(defaultHtml);
        
        // 保存初始内容到Ref
        initialContentRef.current = { html: defaultHtml, delta: defaultDelta };
        console.log('使用默认值初始化活动详情，初始内容已保存到Ref');
        
        // 如果编辑器已初始化，清空内容
        if (quillRef.current) {
          console.log('编辑器已初始化，清空内容');
          quillRef.current.setText('');
        }
      }
    } catch (err) {
      console.error('获取活动详情失败:', err);
      
      // 错误情况下，使用默认值
      const defaultHtml = '';
      const defaultDelta = '';
      
      // 更新活动详情状态为默认值
      setCommunityDetail({
        html: defaultHtml,
        delta: defaultDelta
      });
      setPreviewHtml(defaultHtml);
      
      // 保存初始内容到Ref
      initialContentRef.current = { html: defaultHtml, delta: defaultDelta };
      
      const errorMessage = err instanceof Error ? err.message : '获取活动详情失败';
      showToast(errorMessage, 'error');
      
      // 如果编辑器已初始化，清空内容
      if (quillRef.current) {
        console.log('获取活动详情失败，编辑器已初始化，清空内容');
        quillRef.current.setText('');
      }
    } finally {
      setIsLoadingDetail(false);
    }
  };
  
  // 保存活动详情
  const saveCommunityDetail = async () => {
    if (!form.id) {
      console.log('自动保存跳过: 没有活动ID');
      // 清除定时器
      if (saveTimerRef.current) {
        clearInterval(saveTimerRef.current);
        saveTimerRef.current = null;
        setAutoSaveCountdown(0);
      }
      return;
    }
    
    // 添加空内容检查，避免将空内容保存到数据库
    // 确保只有有效的编辑器内容才会被保存
    console.log('=== 自动保存空内容检查 ===');
    console.log('保存的活动ID:', form.id);
    
    // 直接从Quill编辑器获取最新内容，避免依赖communityDetail状态
    let currentHtml = communityDetail.html;
    let currentDelta = communityDetail.delta;
    
    // 如果Quill编辑器实例存在，直接获取最新内容
    if (quillRef.current) {
      console.log('从Quill编辑器直接获取最新内容');
      currentHtml = quillRef.current.root.innerHTML;
      currentDelta = JSON.stringify(quillRef.current.getContents());
    }
    
    console.log('当前HTML内容:', currentHtml);
    console.log('当前Delta内容:', currentDelta);
    
    // 优化空值判断逻辑：只要HTML或Delta中有一个有内容，就认为有实际内容
    
    // 检查HTML内容是否为空
    const isHtmlEmpty = !currentHtml || currentHtml.trim() === '' || currentHtml.trim() === '<p><br></p>' || currentHtml.trim() === '<br>' || currentHtml.trim() === '<p></p>';
    console.log('HTML空检查结果:', isHtmlEmpty);
    
    // 检查Delta内容是否为空
    // 特别处理Delta为空字符串的情况
    const isDeltaEmpty = !currentDelta || currentDelta.trim() === '' || currentDelta.trim() === '{}' || currentDelta.trim() === '{"ops":[]}' || currentDelta.trim() === '{"ops":[{"insert":"\n"}]}';
    console.log('Delta空检查结果:', isDeltaEmpty);
    
    // 只有当HTML和Delta都为空时，才跳过保存
    if (isHtmlEmpty && isDeltaEmpty) {
      console.warn('自动保存跳过: 活动详情为空');
      // 保存失败（空内容），清除定时器，等待下一次内容变更
      if (saveTimerRef.current) {
        clearInterval(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      // 重置倒计时显示
      setAutoSaveCountdown(0);
      return;
    }
    
    // 有实际内容，继续保存
    console.log('=== 检测到活动详情有内容，准备保存 ===');
    console.log('HTML有内容:', !isHtmlEmpty);
    console.log('Delta有内容:', !isDeltaEmpty);
    
    try {
      setIsSavingDetail(true);
      console.log('开始自动保存活动详情，活动ID:', form.id);
      
      // 更新communityDetail状态，确保状态同步
      setCommunityDetail(prev => ({
        ...prev,
        html: currentHtml,
        delta: currentDelta
      }));
      
      const res = await fetch('/api/activity/community', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          activite_id: form.id,
          html: currentHtml,
          delta: currentDelta
        })
      });
      
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`保存活动详情失败: ${res.statusText} - ${errorText}`);
      }
      
      // 更新最后保存时间
      const now = new Date();
      const timeString = now.toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      setLastSaved(timeString);
      console.log('活动详情保存成功，活动ID:', form.id);
      
      // 保存成功后，更新初始内容Ref为当前内容，避免重复触发自动保存
      initialContentRef.current = { html: currentHtml, delta: currentDelta };
      console.log('保存成功，更新初始内容Ref为当前内容');
      
      // 保存成功，清除当前定时器，等待下一次内容变更
      if (saveTimerRef.current) {
        clearInterval(saveTimerRef.current);
        saveTimerRef.current = null;
        console.log('自动保存成功，清除定时器，等待下一次内容变更');
      }
      // 重置倒计时显示
      setAutoSaveCountdown(0);
    } catch (err) {
      console.error('保存活动详情失败:', err);
      const errorMessage = err instanceof Error ? err.message : '保存活动详情失败';
      showToast(errorMessage, 'error');
      
      // 保存失败，清除定时器，等待下一次内容变更
      if (saveTimerRef.current) {
        clearInterval(saveTimerRef.current);
        saveTimerRef.current = null;
        console.log('自动保存失败，清除定时器，等待下一次内容变更');
      }
      // 重置倒计时显示
      setAutoSaveCountdown(0);
    } finally {
      setIsSavingDetail(false);
    }
  };
  
  // 重置自动保存定时器
  const resetAutoSaveTimer = () => {
    console.log('重置自动保存定时器...');
    
    // 清除之前的所有定时器
    if (saveTimerRef.current) {
      console.log('清除之前的定时器:', saveTimerRef.current);
      clearInterval(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    
    // 重置倒计时为60秒
    setAutoSaveCountdown(60);
    console.log('设置自动保存倒计时为60秒');
    
    // 启动倒计时，60秒后自动保存
    const countdownInterval = setInterval(() => {
      setAutoSaveCountdown(prev => {
        console.log('自动保存倒计时:', prev, '秒');
        if (prev <= 1) {
          // 倒计时结束，清除定时器并保存
          console.log('自动保存倒计时结束，触发保存...');
          clearInterval(countdownInterval);
          saveTimerRef.current = null;
          // 调用保存函数
          saveCommunityDetail();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    
    // 保存定时器引用
    saveTimerRef.current = countdownInterval;
    console.log('自动保存定时器启动:', countdownInterval);
  };
  
  // 编辑活动时的处理
  const handleEdit = (item: Activity) => {
    console.log('切换活动，开始获取详情数据，活动ID:', item.id);
    
    // 切换活动时清除所有定时器，防止异常保存
    if (saveTimerRef.current) {
      console.log('切换活动，清除现有定时器');
      clearInterval(saveTimerRef.current);
      saveTimerRef.current = null;
      setAutoSaveCountdown(0);
    }
    
    // 重置初始内容Ref，确保新活动的初始内容正确
    console.log('切换活动，重置初始内容Ref');
    initialContentRef.current = null;
    
    // 设置新的活动数据
    setForm(item);
    setIsEditorVisible(true);
    
    // 获取新活动的详情，等待数据获取完成后再更新编辑器内容
    fetchCommunityDetail(item.id!);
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

  const updateItemSortNumber = async (id: string, num: number) => {
    if (!id || !Number.isInteger(num) || num < 1) return;
    try {
      setSaving(true);
      const res = await fetch(`/api/activity/update/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sort_number: num }),
      });
      if (!res.ok) throw new Error("保存排序失败");
    } catch (err) {
      await fetchList();
      const errorMessage = err instanceof Error ? err.message : "保存排序失败";
      showToast(errorMessage, 'error');
    } finally {
      setSaving(false);
    }
  };

  const onSortInputChange = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const num = parseInt(raw, 10);
    setList((prev) =>
      prev.map((a) => (a.id === id ? { ...a, sort_number: Number.isNaN(num) ? null : num } : a))
    );
  };

  const onSortInputBlur = (id: string, currentVal: number | null | undefined) => {
    if (typeof currentVal !== "number" || !Number.isInteger(currentVal) || currentVal < 1) {
      void fetchList();
      return;
    }
    void updateItemSortNumber(id, currentVal);
  };

  const handleDropAt = async (targetIndex: number) => {
    const from = dragIndex.current;
    dragIndex.current = null;
    if (saving || ordering.current || from === null || from === targetIndex || !list[from]) return;

    const next = [...list];
    const [moved] = next.splice(from, 1);
    next.splice(targetIndex, 0, moved);
    const expected = Object.fromEntries(list.map(item => [item.id, item.sort_number ?? null]));
    ordering.current = true;
    setSaving(true);
    setList(next.map((item, index) => item.sort_number === index + 1
      ? item : { ...item, sort_number: index + 1 }));
    try {
      const res = await fetch("/api/activity/sort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: next.map(item => item.id), expected }),
      });
      const result = await res.json();
      if (!res.ok || result.success !== true) throw new Error(result.error || "保存排序失败");
      showToast("排序已保存", "success");
    } catch (err) {
      setList(list);
      // Another editor may have committed, or our response may have been lost.
      await fetchList();
      showToast(err instanceof Error ? err.message : "保存排序失败", "error");
    } finally {
      ordering.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(360px,1fr)_minmax(360px,1fr)]">
      {/* 左侧活动列表 */}
      <section className="glass-panel overflow-hidden flex flex-col xl:row-span-2">
        <div className="flex items-center justify-between border-b border-white/5 px-6 py-5">
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight">活动列表</h3>
            <p className="text-xs text-muted mt-1">拖拽卡片或输入序号进行排序</p>
          </div>
          <span className="pill bg-primary/10 text-primary border-primary/20 text-xs font-bold">
            {list.length} 个活动
          </span>
        </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar bg-black/20">
            {loading ? (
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
                      value={item.sort_number ?? ""}
                      onChange={(e) => { e.stopPropagation(); item.id && onSortInputChange(item.id, e); }}
                      onBlur={(e) => { e.stopPropagation(); item.id && onSortInputBlur(item.id, item.sort_number); }}
                      onFocus={(e) => e.stopPropagation()}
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
                  <img src={form.cover_url} alt="活动封面" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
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
        <section className="glass-panel p-6 space-y-4 xl:col-start-2 xl:row-start-1">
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
                  disabled={isSavingDetail}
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
