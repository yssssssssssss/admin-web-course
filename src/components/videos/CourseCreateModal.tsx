"use client";
import { useState, useRef, useEffect } from 'react';
import Image from 'next/image';

// 定义课程创建表单数据接口
export interface CourseFormData {
  title: string;
  description: string;
  cover_image?: string;
}

// 定义弹窗props接口
export interface CourseCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (courseId: string) => void;
  userId: string;
  // 编辑模式相关属性
  isEditMode?: boolean;
  courseData?: {
    id: string;
    course_id?: string; // 兼容不同API返回的ID字段名
    title: string;
    description: string;
    cover_image_url?: string;
    cover_image?: string; // 兼容不同API返回的封面字段名
  };
}

// 课程创建弹窗组件
export const CourseCreateModal: React.FC<CourseCreateModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  userId,
  isEditMode = false,
  courseData,
}) => {
  const canUploadInBrowser =
    typeof window !== 'undefined' &&
    typeof FormData !== 'undefined' &&
    typeof XMLHttpRequest !== 'undefined';

  // 表单状态
  const [formData, setFormData] = useState<CourseFormData>({
    title: courseData?.title || '',
    description: courseData?.description || '',
  });

  // 当isOpen、isEditMode或courseData变化时，更新表单数据
  useEffect(() => {
    if (isEditMode && courseData) {
      setFormData({
        title: courseData.title,
        description: courseData.description,
        cover_image: courseData.cover_image_url || (courseData as any).cover_image // 更新封面图片URL到formData
      });
      // 确保在编辑模式下设置正确的封面预览，无论isOpen如何变化
      const currentCover = courseData.cover_image_url || (courseData as any).cover_image;
      if (currentCover) {
        setCoverPreview(currentCover);
      } else {
        setCoverPreview(null);
      }
    }
  }, [isEditMode, courseData]);

  // 上传相关状态
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverUploadProgress, setCoverUploadProgress] = useState(0);

  // UI状态
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string>('');

  // 引用
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  // 处理背景点击关闭弹窗
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // 使用React ref代替document.querySelector以避免与DevTools冲突
      // 检查点击是否发生在弹窗内容区域外部
      if (modalRef.current && !modalRef.current.contains(event.target as Node)) {
        // 确保点击的是背景遮罩层，而不是其他可能的元素
        const isOverlay = (event.target as HTMLElement).classList.contains('modal-overlay');
        if (isOverlay) {
          onClose();
        }
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.body.style.overflow = 'hidden'; // 阻止背景滚动
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.body.style.overflow = 'unset'; // 恢复背景滚动
      };
    }
  }, [isOpen, onClose]);

  // 处理按键事件
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  // 重置表单状态
  useEffect(() => {
    if (!isOpen) {
      setFormData({
        title: '',
        description: '',
      });
      setCoverFile(null);
      setCoverPreview(null);
      setErrors({});
      setMessage('');
    }
  }, [isOpen]);

  // 表单字段变更处理
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // 清除该字段的错误信息
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  // 封面图片选择处理
  const handleCoverSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    // 非常重要：阻止所有默认行为和事件冒泡
    e.preventDefault();
    e.stopPropagation();

    const file = e.target.files?.[0];
    if (!file) return;

    // 完全移除浏览器对图片的默认处理方式
    e.target.blur(); // 移除焦点，防止某些浏览器行为
    (document.activeElement as HTMLElement)?.blur(); // 确保文档中没有活动元素

    // 验证文件类型和大小
    const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setMessage('请上传有效的图片文件 (JPEG, PNG, GIF, WebP)');
      return;
    }

    if (file.size > 10 * 1024 * 1024) { // 10MB
      setMessage('图片大小不能超过10MB');
      return;
    }

    // 创建安全的预览，避免触发浏览器默认弹窗
    try {
      // 使用FileReader代替直接的ObjectURL，避免某些浏览器的默认预览行为
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setCoverFile(file);
          setCoverPreview(event.target.result as string);
          setMessage('');
        }
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('创建预览失败:', error);
      // 如果FileReader失败，回退到使用ObjectURL
      const previewUrl = URL.createObjectURL(file);
      setCoverFile(file);
      setCoverPreview(previewUrl);
      setMessage('');
    }

    // 检查浏览器支持
    if (!canUploadInBrowser) {
      setMessage('当前环境不支持文件上传');
      return;
    }

    // 上传图片
    try {
      setCoverUploading(true);
      setCoverUploadProgress(0);

      // 使用FormData上传文件到服务器API
      const formData = new FormData();
      formData.append('cover', file);

      // 使用XMLHttpRequest以支持进度监控
      const coverUrl = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        xhr.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable) {
            const progress = (event.loaded / event.total) * 100;
            setCoverUploadProgress(Math.round(progress));
          }
        });

        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const response = JSON.parse(xhr.responseText);
              if (response.success && response.data?.coverUrl) {
                resolve(response.data.coverUrl);
              } else {
                throw new Error(response.message || '封面上传失败');
              }
            } catch (error) {
              reject(error);
            }
          } else {
            reject(new Error(`服务器错误: ${xhr.status}`));
          }
        });

        xhr.addEventListener('error', () => {
          reject(new Error('网络错误，请重试'));
        });

        xhr.open('POST', '/api/upload-cover');
        xhr.send(formData);
      });

      // 更新表单数据中的封面URL
      setFormData(prev => ({
        ...prev,
        cover_image: coverUrl as string
      }));
    } catch (error) {
      console.error('上传封面失败:', error);
      setMessage(error instanceof Error ? error.message : '封面上传失败，请重试');
      setCoverFile(null);
      setCoverPreview(null);
    } finally {
      setCoverUploading(false);
      setCoverUploadProgress(0);
    }
  };

  // 移除封面图片
  const handleRemoveCover = () => {
    setCoverFile(null);
    setCoverPreview(null);
    setFormData(prev => ({
      ...prev,
      cover_image: undefined
    }));
  };

  // 表单验证
  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.title.trim()) {
      newErrors.title = '请输入课程标题';
    } else if (formData.title.length > 100) {
      newErrors.title = '课程标题不能超过100个字符';
    }

    if (formData.description.length > 1000) {
      newErrors.description = '课程简介不能超过1000个字符';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 创建或更新课程
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 验证表单
    if (!validateForm()) {
      return;
    }

    // 验证用户ID是否有效
    if (!userId || userId === 'temp-user-id' || userId === 'user_example_id') {
      setMessage('用户未登录或用户ID无效，无法' + (isEditMode ? '更新' : '创建') + '课程');
      return;
    }

    setIsSubmitting(true);
    setMessage('');

    try {
      let data;
      if (isEditMode && courseData) {
        const editId = courseData.id || (courseData as any).course_id;
        if (!editId) throw new Error('找不到课程 ID，无法更新');

        const res = await fetch(`/api/videos/${editId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: formData.title.trim(),
            description: formData.description.trim(),
            coverImage: formData.cover_image ?? ''
          })
        })
        const json = await res.json()
        if (!res.ok) {
          throw new Error(json.error || '更新课程失败')
        }
        data = json.course
        setMessage('课程更新成功！')
      } else {
        const res = await fetch('/api/videos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: formData.title.trim(),
            description: formData.description.trim(),
            coverImage: formData.cover_image ?? ''
          })
        })
        const json = await res.json()
        if (!res.ok) {
          throw new Error(json.error || '创建课程失败')
        }
        data = json.course
        setMessage('课程创建成功！')
      }

      // 调用成功回调
      if (onSuccess) {
        onSuccess(data.course_id || data.id);
      }

      // 延迟关闭，让用户看到成功消息
      setTimeout(() => {
        onClose();
      }, 1500);

    } catch (error) {
      console.error((isEditMode ? '更新课程失败' : '创建课程失败') + ':', error);
      setMessage(error instanceof Error ? error.message : (isEditMode ? '更新课程失败，请重试' : '创建课程失败，请重试'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // 如果弹窗未打开，则不渲染
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 animate-fadeIn modal-overlay"
    // 移除onClick={onClose}以避免点击任何地方都关闭弹窗
    >
      <div
        ref={modalRef}
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-800 text-white rounded-xl shadow-2xl animate-slideIn modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 弹窗头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-xl font-bold text-white">{isEditMode ? '编辑专栏信息' : '新建专栏信息'}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
            aria-label="关闭"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 消息提示 */}
        {message && (
          <div className={`px-6 py-3 text-sm ${message.includes('成功') ? 'bg-green-900/50 text-green-300 border border-green-800' : 'bg-red-900/50 text-red-300 border border-red-800'}`}>
            {message}
          </div>
        )}

        {/* 表单内容 */}
        <form onSubmit={handleSubmit} className="px-6 py-4">
          <div className="space-y-6">
            {/* 专栏课程标题 */}
            <div>
              <label htmlFor="title" className="block text-sm font-medium text-slate-300 mb-1">
                课程标题 <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                id="title"
                name="title"
                value={formData.title}
                onChange={handleInputChange}
                placeholder="请输入课程标题"
                className={`w-full px-4 py-2.5 rounded-lg border ${errors.title ? 'border-red-600 bg-red-900/30' : 'border-slate-600 bg-slate-700'} focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all text-white placeholder:text-slate-400`}
                maxLength={100}
              />
              {errors.title && (
                <p className="mt-1 text-xs text-red-400">{errors.title}</p>
              )}
              <p className="mt-1 text-xs text-slate-400">{formData.title.length}/100</p>
            </div>

            {/* 专栏课程简介 */}
            <div>
              <label htmlFor="description" className="block text-sm font-medium text-slate-300 mb-1">
                课程简介（可选）
              </label>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                placeholder="请输入课程简介（可选）"
                rows={4}
                className={`w-full px-4 py-2.5 rounded-lg border ${errors.description ? 'border-red-600 bg-red-900/30' : 'border-slate-600 bg-slate-700'} focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all resize-none text-white placeholder:text-slate-400`}
                maxLength={1000}
              />
              {errors.description && (
                <p className="mt-1 text-xs text-red-400">{errors.description}</p>
              )}
              <p className="mt-1 text-xs text-slate-400">{formData.description.length}/1000</p>
            </div>

            {/* 课程封面 */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                课程封面（可选）
              </label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <input
                    type="file"
                    ref={coverFileInputRef}
                    onChange={handleCoverSelect}
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    style={{ display: 'none' }}
                    capture={false}
                    onClick={(e) => {
                      // 清除之前的选择，确保每次点击都会触发change事件
                      (e.target as HTMLInputElement).value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => coverFileInputRef.current?.click()}
                    className="text-sm border border-slate-600 rounded-lg px-3 py-2 hover:border-blue-400 transition-colors cursor-pointer w-full bg-slate-700 hover:bg-slate-600 flex items-center justify-center gap-2 text-white"
                  >
                    <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    选择封面图片
                  </button>
                  {coverUploading && (
                    <div className="mt-2 space-y-1">
                      <div className="w-full h-2 bg-blue-900/30 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-500 transition-all duration-300"
                          style={{ width: `${coverUploadProgress}%` }}
                        />
                      </div>
                      <p className="text-xs text-blue-400">正在上传 ({coverUploadProgress}%)...</p>
                    </div>
                  )}
                </div>

                {/* 封面预览 */}
                <div className="md:col-span-1">
                  {coverPreview ? (
                    <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-600 shadow-sm">
                      <Image
                        src={coverPreview}
                        alt="课程封面预览"
                        fill
                        className="object-cover"
                        unoptimized={coverPreview.startsWith('http')}
                      />
                      <button
                        type="button"
                        onClick={handleRemoveCover}
                        className="absolute top-2 right-2 p-1.5 rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors"
                        aria-label="移除封面"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <div className="aspect-[4/3] rounded-lg border border-slate-600 bg-slate-700 flex items-center justify-center">
                      <p className="text-sm text-slate-400">未选择封面</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 底部操作按钮 */}
          <div className="flex justify-end gap-3 mt-8">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting || coverUploading}
              className="px-5 py-2.5 rounded-lg border border-slate-600 text-slate-300 font-medium hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isSubmitting || coverUploading}
              className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium hover:from-blue-500 hover:to-indigo-500 transition-all shadow hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  创建中...
                </div>
              ) : (
                isEditMode ? '保存修改' : '创建专栏'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
