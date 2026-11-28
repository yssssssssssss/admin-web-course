"use client";

import { describeVodUploadError } from "@/lib/vod-upload-error";
import { extractVideoFirstFrame } from "@/lib/video-cover";
import { useCallback, useMemo, useState, useEffect, useRef } from "react";

// 定义上传状态类型
type UploadState = "idle" | "uploading" | "saving";

// 定义媒体信息类型
type MediaInfo = {
  mediaUrl?: string;
  coverUrl?: string;
  duration?: number;
};

// 定义课程信息类型
export type CourseInfo = {
  course_id?: string;
  title: string;
  description: string;
  cover_image: string;
  owner_id?: string;
};

// 定义成功回调数据类型
export type VideoUploadSuccessData = {
  chapter: Chapter;
};

type UploadedVideo = {
  fileId: string;
  videoUrl: string;
  chapterId: string;
};

// 定义章节分类类型
interface ChapterCategory {
  id: string;
  chapters_category: string;
  chapters_sort: number;
  course_id: string;
  created_at: string;
}

// 定义章节数据类型
export interface Chapter {
  id: string;
  title: string;
  chapter_group: string;
  chapters_category?: string;
  chapter_number: number;
  description: string | null;
  created_at: string;
  cover_image_url: string | null;
  video_url: string | null;
  category_id: string;
  chapters_sort?: number;
  course_id?: string;
  transcoding_status?: string;
  transcoding_task_id?: string;
  transcoding_error?: string | null;
}

// 定义弹窗属性接口
export interface VideoUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  courseInfo?: CourseInfo;
  onSuccess?: (data: VideoUploadSuccessData) => void;
  initialValues?: {
    chapterName?: string;
    chapterNumber?: string;
  };
  // 添加章节分类数据支持
  chapterCategories?: ChapterCategory[];
  // 添加章节数据支持，用于计算最大序号
  chapters?: Chapter[];
}

function fileSizeLabel(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = bytes;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) {
    size /= 1000;
    unit++;
  }
  return `${size.toLocaleString("zh-CN", { maximumFractionDigits: 2 })} ${units[unit]}`;
}

function LocalVideoPreview({ file, poster }: { file: File; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const url = URL.createObjectURL(file);
    video.hidden = false;
    // 部分 MOV 只能在转码后预览，保留下面的文件信息和上传操作。
    video.onerror = () => { video.hidden = true; };
    video.src = url;
    return () => {
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return <video ref={ref} aria-label={`视频预览：${file.name}`} controls playsInline preload="metadata"
    poster={poster} className="w-full max-h-56 rounded-lg bg-black object-contain" />;
}

export function VideoUploadModal({
  isOpen,
  onClose,
  courseInfo,
  onSuccess,
  initialValues = {},
  chapterCategories = [],
  chapters = []
}: VideoUploadModalProps) {
  const [title, setTitle] = useState("");
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [coverImage, setCoverImage] = useState("");
  const [coverUploading, setCoverUploading] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  // 只保留图片URL状态用于显示在封面区域，但不用于预览弹窗
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [uploadedVideo, setUploadedVideo] = useState<UploadedVideo | null>(null);
  const uploadIdRef = useRef("");
  const submitting = useRef(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [state, setState] = useState<UploadState>("idle");
  
  // 章节选择相关状态
  const [selectedChapterCategory, setSelectedChapterCategory] = useState<string>(initialValues.chapterName || "");
  
  // 添加文件输入框的引用，用于重置文件输入
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  
  // 使用传入的courseInfo或默认值
  const currentCourseInfo = courseInfo || {
    title: "",
    description: "",
    cover_image: ""
  };

  const disabled = useMemo(() => state !== "idle", [state]);
  
  useEffect(() => {
    if (!isOpen || !videoFile || coverImage) return;
    const controller = new AbortController();
    void extractVideoFirstFrame(videoFile, controller.signal).then(image => {
      if (!controller.signal.aborted) setPreviewImageUrl(image || "");
    });
    return () => controller.abort();
  }, [isOpen, videoFile, coverImage]);

  const courseId = currentCourseInfo.course_id;
  useEffect(() => {
    if (!isOpen || !courseId) return;
    const controller = new AbortController();
    const query = new URLSearchParams({courseId});
    try {
      const receipt = JSON.parse(localStorage.getItem('vod-receipt-' + courseId) || 'null');
      if (receipt) { query.set('uploadId', receipt.chapterId); query.set('fileId', receipt.fileId); }
    } catch { /* Storage may be unavailable. The server also receives upload events. */ }
    void fetch('/api/tencent/upload-signature?' + query, {signal: controller.signal, cache: 'no-store'})
      .then(async response => {
        if (!response.ok) throw new Error('读取待保存视频失败');
        const {uploads} = await response.json();
        const row = uploads?.[0];
        if (!row || controller.signal.aborted || submitting.current || videoFileInputRef.current?.files?.length) return;
        setUploadProgress(100);
        setUploadedVideo({chapterId: row.id, fileId: row.file_id, videoUrl: row.media_url || ''});
        setTitle(row.draft.title || '');
        setCoverImage(row.draft.cover || '');
        setSelectedChapterCategory(row.draft.category || '');
        if (descriptionRef.current) descriptionRef.current.value = row.draft.description || '';
        setStatusMessage('已找到上传完成的视频，可以继续保存章节');
      }).catch(() => { if (!controller.signal.aborted) setValidationError('暂时无法读取待保存的视频，可重新打开上传窗口重试'); });
    return () => controller.abort();
  }, [courseId, isOpen]);

  const refreshMediaInfo = useCallback(async (fileId: string) => {
    try {
      console.log(`开始获取媒体信息，fileId: ${fileId}`);
      const response = await fetch(`/api/tencent/media-info?fileId=${fileId}&uploadId=${uploadIdRef.current}`);
      const data = await response.json();
      
      if (!response.ok) {
        const errorMsg = data.error || "获取媒体信息失败";
        console.error(`获取媒体信息失败: ${errorMsg}`);
        throw new Error(errorMsg);
      }
      
      console.log('媒体信息API返回数据:', data);
      
      // 检查返回数据结构
      const mediaInfo = data.MediaInfoSet?.[0] || data;
      
      const info: MediaInfo = {
        mediaUrl: mediaInfo.PlayInfoSet?.[0]?.Url || data.mediaUrl,
        coverUrl: mediaInfo.CoverUrl || data.coverUrl,
        duration: Number(mediaInfo.MetaData?.Duration ?? data.metadata?.Duration ?? 0),
      };
      
      console.log('处理后的媒体信息:', info);
      
      // 组件内部没有维护 duration 状态，此处仅记录日志
      if (info.duration) {
        console.log('获取到视频时长（秒）:', Math.round(info.duration));
      }
      return info;
    } catch (error) {
      console.error("获取媒体信息过程中出错:", error);
      // 不抛出错误，而是返回一个包含错误信息的对象，让调用方决定如何处理
      return {
        error: error instanceof Error ? error.message : "获取媒体信息过程中发生未知错误"
      } as { error: string };
    }
  }, []);

  // 通用封面上传函数
  const uploadCoverFile = useCallback(async (file: File, isCourseCover: boolean = false) => {
    if (isCourseCover) {
      // 课程封面上传逻辑
    } else {
      setCoverUploading(true);
    }
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/cos/upload-cover?courseId=${encodeURIComponent(courseId || '')}`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "封面上传失败");
      }
      const coverUrl = String(data.coverUrl || "");
      
      if (!isCourseCover) {
        setCoverImage(coverUrl);
      }
      return coverUrl;
    } catch (error) {
      console.error("上传封面失败:", error);
      throw error;
    } finally {
      if (!isCourseCover) {
        setCoverUploading(false);
      }
    }
  }, [courseId]);

  // 处理关闭弹窗并重置状态
  const resetAndClose = useCallback(() => {
    // 重置上传相关状态
    setUploadProgress(0);
    setStatusMessage("");
    setValidationError(null);
    
    // 重置表单状态
    setTitle("");
    if (descriptionRef.current) descriptionRef.current.value = "";
    setCoverImage("");
    setPreviewImageUrl(null);
    setVideoFile(null);
    setUploadedVideo(null);
    setSelectedChapterCategory("");
    
    // 重置文件输入框
    if (videoFileInputRef.current) {
      videoFileInputRef.current.value = '';
    }
    if (coverFileInputRef.current) {
      coverFileInputRef.current.value = '';
    }
    
    onClose();
  }, [onClose]);



  const handleCloseWithReset = useCallback(() => {
    if (!submitting.current) resetAndClose();
  }, [resetAndClose]);

  // 处理视频上传和保存
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    
    // 重置错误状态
    setValidationError(null);
    setStatusMessage("");
    
    // 验证必填字段
    if (!title.trim()) {
      setValidationError("请输入视频标题");
      return;
    }
    
    if (!videoFile && !uploadedVideo) {
      setValidationError("请选择视频文件");
      return;
    }
    
    // 章节分类不是必选项，不需要验证
    
    // 验证视频文件格式
      const ALLOWED_VIDEO_EXTENSIONS = [
        'wmv', 'rm', 'mov', 'mpeg', 'mp4', '3gp', 'flv', 'avi', 'rmvb', 'ts',
        'asf', 'mpg', 'webm', 'mkv', 'm3u8', 'wm', 'asx', 'ram', 'mpe', 'vob',
        'dat', 'mp4v', 'm4v', 'f4v', 'mxf', 'qt', 'ogg'
      ];
      const fileExtension = videoFile?.name.split('.').pop()?.toLowerCase();
      if (!uploadedVideo && (!fileExtension || !ALLOWED_VIDEO_EXTENSIONS.includes(fileExtension))) {
        setValidationError("请上传以下格式的视频：WMV、RM、MOV、MPEG、MP4、3GP、FLV、AVI、RMVB、TS、ASF、MPG、WEBM、MKV、M3U8、WM、ASX、RAM、MPE、VOB、DAT、MP4V、M4V、F4V、MXF、QT、OGG");
        return;
      }
    
    const description = descriptionRef.current?.value ?? "";
    submitting.current = true;
    let uploaded = uploadedVideo;
    try {
      if (!currentCourseInfo.course_id) throw new Error("请先选择课程");
      if (!uploaded && videoFile) {
        setState("uploading");
        setUploadProgress(0);
        setStatusMessage("正在连接腾讯云点播…");
        // getRandomValues 也支持通过局域网 HTTP 访问后台。
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
        const chapterId = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
        const TcVod = (await import("vod-js-sdk-v6")).default;
        uploadIdRef.current = chapterId;
        const tcVod = new TcVod({getSignature: async () => {
          const response = await fetch('/api/tencent/upload-signature', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({courseId, uploadId: chapterId, draft: {title, description, cover: coverImage, category: selectedChapterCategory}}),
          });
          const auth = await response.json();
          if (!response.ok) throw new Error(auth.error || '无法获取上传凭证');
          return auth.signature;
        }});
        const uploader = tcVod.upload({
          mediaFile: videoFile,
          mediaName: title,
        });
        uploader.on("media_progress", ({ percent }: { percent: number }) => {
          if (Number.isFinite(percent)) {
            setUploadProgress(Math.min(99, Math.max(0, Math.floor(percent * 100))));
          }
          setStatusMessage("正在上传视频，请保持页面打开。");
        });

        const result = await uploader.done();
        uploaded = { fileId: result.fileId, videoUrl: result.video?.url || "", chapterId };
        try { localStorage.setItem('vod-receipt-' + courseId, JSON.stringify({fileId: result.fileId, chapterId})); } catch {}
        setUploadedVideo(uploaded);
        setUploadProgress(100);
      }
      if (!uploaded) throw new Error("请选择视频文件");
      uploadIdRef.current = uploaded.chapterId;
      setState("saving");
      setStatusMessage("文件已上传，正在保存章节…");
      let videoUrl = uploaded.videoUrl;
      if (!videoUrl) {
        const info = await refreshMediaInfo(uploaded.fileId);
        if ("mediaUrl" in info) videoUrl = info.mediaUrl || "";
      }

      // 如果没有上传封面图片但有自动生成的预览图片，上传预览图片作为封面
      let finalCoverImage = coverImage;
      if (!coverImage && previewImageUrl) {
        try {
          setStatusMessage("正在上传自动生成的封面图片...");
          
          // 将预览图片URL转换为Blob对象
          const response = await fetch(previewImageUrl);
          if (!response.ok) {
            throw new Error(`获取预览图片失败，状态码: ${response.status}`);
          }
          const blob = await response.blob();
          
          // 创建文件对象
          const coverFile = new File([blob], 'video-cover.jpg', { type: 'image/jpeg' });
          console.log('创建封面文件成功，文件大小:', coverFile.size, '字节');
          
          // 上传封面图片
          finalCoverImage = await uploadCoverFile(coverFile);
          console.log('自动生成的封面图片上传成功:', finalCoverImage);
        } catch (error) {
          console.error('上传自动生成的封面图片失败:', error);
          setStatusMessage("视频上传成功，但自动生成封面上传失败，将使用默认封面");
          // 不中断流程，继续保存章节信息
        }
      } else if (!coverImage && !previewImageUrl) {
        console.log('没有封面图片，将使用默认封面');
      } else {
        console.log('使用用户手动上传的封面图片');
      }
      
      const category = chapterCategories.find(item => item.id === selectedChapterCategory);
      const chapterNumber = selectedChapterCategory
        ? 1 + Math.max(0, ...chapters.filter(item => item.category_id === selectedChapterCategory).map(item => item.chapter_number))
        : 0;
      setStatusMessage("正在保存章节信息…");
      const response = await fetch(`/api/courses/${currentCourseInfo.course_id}/chapters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uploadChapterId: uploaded.chapterId,
          title,
          description,
          cover_image_url: finalCoverImage,
          video_url: videoUrl,
          chapter_group: category?.chapters_category || "",
          category_id: selectedChapterCategory,
          chapter_number: chapterNumber,
          transcoding_task_id: uploaded.fileId,
          transcoding_status: "PROCESSING",
        }),
      });
      const saved = await response.json();
      if (!response.ok || !saved.chapter?.id) throw new Error(saved.error || "未收到章节保存确认");
      try { localStorage.removeItem('vod-receipt-' + courseId); } catch {}
      onSuccess?.({ chapter: saved.chapter });
      resetAndClose();
    } catch (error) {
      const reason = error instanceof Error ? error.message : "请求失败";
      setStatusMessage("");
      setValidationError(uploaded
        ? `视频文件已上传，章节保存尚未确认。请点击“重试保存章节”，无需重新上传。详情：${reason}`
        : `视频上传失败：${describeVodUploadError(error)}`);
    } finally {
      submitting.current = false;
      setState("idle");
    }
  }, [title, coverImage, videoFile, uploadedVideo, courseId, refreshMediaInfo, currentCourseInfo, onSuccess, previewImageUrl, uploadCoverFile, resetAndClose, chapterCategories, chapters, selectedChapterCategory]);

  // 处理点击外部关闭弹窗
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(event.target as Node)) {
        handleCloseWithReset();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.body.style.overflow = 'hidden'; // 禁止背景滚动
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.body.style.overflow = 'unset'; // 恢复背景滚动
    };
  }, [isOpen, handleCloseWithReset]);

  // 处理ESC键关闭弹窗
  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing && event.keyCode !== 229 && isOpen) {
        handleCloseWithReset();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEsc);
    }

    return () => {
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, handleCloseWithReset]);

  // 如果弹窗未打开，不渲染任何内容
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 animate-fade-in">
      <div 
        ref={modalRef}
        className="relative bg-slate-800 text-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto animate-scale-in"
      >
        {/* 弹窗头部 */}
        <div className="flex items-center justify-between p-6 border-b border-slate-700">
          <h2 className="text-xl font-bold text-white">上传视频</h2>
          <button
            onClick={handleCloseWithReset}
            className="text-slate-300 hover:text-white p-2 rounded-full hover:bg-slate-700 transition-all"
            disabled={disabled}
            aria-label="关闭"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 弹窗内容 */}
        <div className="p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">视频标题 <span className="text-red-400">*</span></label>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="w-full rounded-xl border border-slate-600 bg-slate-700 px-4 py-2.5 text-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-900/50 focus:outline-none transition-all duration-300 hover:border-slate-500"
                placeholder="输入章节课程标题"
                disabled={disabled}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="chapter-video-description" className="text-sm font-medium text-slate-300">视频介绍</label>
              <textarea
                id="chapter-video-description"
                ref={descriptionRef}
                className="min-h-[100px] w-full rounded-xl border border-slate-600 bg-slate-700 px-4 py-2.5 text-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-900/50 focus:outline-none transition-all duration-300 hover:border-slate-500 resize-y"
                placeholder="介绍本章节内容、学习要点等"
                disabled={disabled}
              />
            </div>

            {/* 章节分类选择 */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">章节分类</label>
              <select
                value={selectedChapterCategory}
                onChange={(e) => {
                  const categoryId = e.target.value;
                  setSelectedChapterCategory(categoryId);
                }}
                className="w-full rounded-xl border border-slate-600 bg-slate-700 px-4 py-2.5 text-white focus:border-blue-500 focus:ring-2 focus:ring-blue-900/50 focus:outline-none transition-all duration-300 hover:border-slate-500"
                disabled={disabled || chapterCategories.length === 0}
              >
                <option value="">请选择章节分类</option>
                {chapterCategories.map(category => (
                  <option key={category.id} value={category.id}>
                    {category.chapters_category}
                  </option>
                ))}
              </select>
              {chapterCategories.length === 0 && (
                <p className="text-xs text-yellow-400">未选择分类的视频会保存在“未分类”中。</p>
              )}
            </div>





            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">视频封面图片</label>
              <div className="relative">
                <input
                  ref={coverFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    // 防止浏览器默认行为
                    event.preventDefault();
                    event.stopPropagation();
                    
                    const file = event.target.files?.[0];
                    if (file) {
                      console.log('选择的封面图片:', file);
                      // 上传但不显示预览
                      uploadCoverFile(file);
                    }
                  }}
                  className="w-full h-full opacity-0 absolute inset-0 cursor-pointer z-10"
                  disabled={state !== "idle"}
                />
                <div 
                  className="border-2 border-dashed border-slate-600 px-6 py-10 text-center bg-slate-700 hover:border-blue-400 transition-all duration-300 cursor-pointer hover:shadow-md relative overflow-hidden"
                  onClick={(e) => {
                    // 确保点击div时触发input的点击事件
                    e.preventDefault();
                    if (coverFileInputRef.current && state === "idle") {
                      coverFileInputRef.current.click();
                    }
                  }}
                >
                  {/* 封面图片作为背景，铺满整个容器并置于底层 */}
                  {(coverImage || previewImageUrl) && (
                    <div className="absolute inset-0 z-0">
                      <img 
                        src={coverImage || previewImageUrl || undefined}
                        alt="视频封面" 
                        className="w-full h-full object-cover" 
                        style={{ opacity: 0.6 }}
                      />
                    </div>
                  )}
                  
                  {/* 上传提示内容，保持在顶层 */}
                  <div className="relative z-10">
                    <svg className="w-12 h-12 mx-auto text-slate-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                    </svg>
                    <p className="text-slate-300 font-medium">点击或拖拽封面图片到此处上传</p>
                    <p className="text-xs text-slate-400 mt-2">支持 JPG、PNG、WebP 等常见图片格式</p>
                    
                    {/* 状态提示区域 */}
                    <div className="mt-3">
                      {coverImage ? (
                        <p className="text-sm text-blue-400 mb-2">
                          <svg className="inline w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          已上传封面图片
                        </p>
                      ) : previewImageUrl ? (
                        <p className="text-sm text-green-400 mb-2">
                          <svg className="inline w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          已自动生成视频封面
                        </p>
                      ) : videoFile && previewImageUrl === null ? (
                        <p className="text-sm text-yellow-400 mb-2">
                          <svg className="inline w-4 h-4 mr-1 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          正在自动生成视频封面...
                        </p>
                      ) : videoFile ? (
                        <p role="status" className="mb-2 text-sm text-slate-300">
                          当前浏览器无法生成封面。可以直接上传视频，也可以手动选择封面。
                        </p>
                      ) : null}
                    </div>
                  </div>
                  {coverUploading && (
                    <p className="text-sm text-indigo-400 mt-3 flex items-center justify-center">
                      <svg className="w-4 h-4 mr-1 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      上传中...
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="chapter-video-file" className="text-sm font-medium text-slate-300">视频文件 <span className="text-red-400">*</span></label>
              <div className="relative">
                <input
                  id="chapter-video-file"
                  ref={videoFileInputRef}
                  type="file"
                  accept="video/*,.wmv,.rm,.mov,.mpeg,.mp4,.3gp,.flv,.avi,.rmvb,.ts,.asf,.mpg,.webm,.mkv,.m3u8,.wm,.asx,.ram,.mpe,.vob,.dat,.mp4v,.m4v,.f4v,.mxf,.qt,.ogg"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      console.log('选择的视频文件:', file);
                      setUploadedVideo(null);
                      setUploadProgress(0);
                      setValidationError(null);
                      setPreviewImageUrl(null);
                      setVideoFile(file);
                    }
                  }}
                  className={videoFile || uploadedVideo ? "hidden" : "peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"}
                  disabled={disabled}
                />
                {uploadedVideo && !videoFile ? <div className="flex items-center justify-between gap-3 p-5">
                  <p>视频文件已上传，可继续保存章节</p>
                  <button type="button" disabled={disabled} onClick={() => videoFileInputRef.current?.click()}>选择其他文件</button>
                </div> : videoFile ? (
                  <div className="space-y-3 rounded-xl border border-slate-600 bg-slate-700/50 p-4">
                    <LocalVideoPreview file={videoFile} poster={previewImageUrl || undefined} />
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-all text-sm font-medium text-white">{videoFile.name}</p>
                        <p className="mt-1 text-xs text-slate-300">{fileSizeLabel(videoFile.size)}</p>
                      </div>
                      {!disabled && (
                        <button type="button" onClick={() => videoFileInputRef.current?.click()}
                          className="shrink-0 rounded-lg px-3 py-2 text-sm text-blue-300 hover:bg-slate-600">
                          更换文件
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border-2 border-dashed border-slate-600 bg-slate-700 px-6 py-10 text-center peer-hover:border-blue-400 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400">
                    <svg className="w-12 h-12 mx-auto text-slate-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <p className="text-slate-300 font-medium">点击或拖拽视频文件到此处上传</p>
                    <p className="text-xs text-slate-400 mt-2">允许上传的视频格式：WMV、RM、MOV、MPEG、MP4、3GP、FLV、AVI、RMVB、TS、ASF、MPG、WEBM、MKV、M3U8、WM、ASX、RAM、MPE、VOB、DAT、MP4V、M4V、F4V、MXF、QT、OGG</p>
                  </div>
                )}
              </div>
            </div>

            {(disabled || uploadedVideo) && (
              <div className="rounded-xl bg-slate-700 p-4">
                <div className="mb-2 flex justify-between text-sm text-white">
                  <span>视频上传进度</span><span>{uploadProgress}%</span>
                </div>
                <progress aria-label="视频上传进度" max={100} value={uploadProgress} className="block h-2 w-full accent-blue-400" />
              </div>
            )}

            {validationError && (
              <div role="alert" className="p-4 rounded-xl text-sm bg-red-900/50 text-red-300 border border-red-800 shadow-sm animate-fade-in">
                <div className="flex items-start">
                  <svg className="w-5 h-5 mr-2 text-red-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <p>{validationError}</p>
                </div>
              </div>
            )}

            {statusMessage && (
              <div className={`p-4 rounded-xl text-sm shadow-sm animate-fade-in flex items-start ${statusMessage.includes("失败") ? 'bg-red-900/50 text-red-300 border border-red-800' : 'bg-blue-900/50 text-blue-300 border border-blue-800'}`}>
                {statusMessage.includes("失败") ? (
                  <svg className="w-5 h-5 mr-2 text-red-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5 mr-2 text-blue-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
                <p>{statusMessage}</p>
              </div>
            )}

            <div className="flex gap-4">
              <button
                type="button"
                onClick={handleCloseWithReset}
                className="flex-1 rounded-xl bg-slate-700 border border-slate-600 py-3 font-medium text-white hover:bg-slate-600 transition-all duration-300 shadow-sm disabled:opacity-50 disabled:pointer-events-none"
                disabled={state !== "idle"}
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-3 font-medium text-white hover:from-blue-500 hover:to-indigo-500 focus:from-blue-500 focus:to-indigo-500 transition-all duration-300 shadow hover:shadow-md disabled:opacity-50 disabled:pointer-events-none card-hover flex items-center justify-center gap-2"
                disabled={state !== "idle"}
              >
                {state === "saving"
                  ? "保存中..."
                  : state === "uploading"
                    ? "上传中..."
                    : uploadedVideo ? "重试保存章节" : "上传并保存章节"}
              </button>
            </div>
          </form>
        </div>

        {/* 移除图片预览模态框 */}
      </div>
    </div>
  );
}
