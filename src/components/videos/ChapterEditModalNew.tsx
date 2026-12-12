"use client";

import Image from 'next/image';
import { describeVodUploadError } from '@/lib/vod-upload-error';
import { extractVideoFirstFrame } from '@/lib/video-cover';
import React, { useState, useRef, useEffect } from 'react';

// 定义章节数据类型
interface ChapterData {
  uploadId?: string;
  id: string;
  title: string;
  description?: string | null;
  cover_image_url?: string | null;
  video_url?: string | null;
  transcoding_status?: string;
  transcoding_task_id?: string;
}

// 表单验证状态接口
interface FormErrors {
  uploadId?: string;
  title?: string;
  description?: string;
  cover_image_url?: string;
  video_url?: string;
  id?: string;
  transcoding_status?: string;
  transcoding_task_id?: string;
}

interface ChapterEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapter: ChapterData | null;
  onSave: (updatedData: Partial<ChapterData>) => Promise<void>;
}

const ChapterEditModal: React.FC<ChapterEditModalProps> = ({
  isOpen,
  onClose,
  chapter,
  onSave
}) => {
  // 表单状态
  const uploadIdRef = useRef('');
  const [formData, setFormData] = useState<ChapterData>(chapter || {} as ChapterData);
  const [originalFormData, setOriginalFormData] = useState<ChapterData>(chapter || {} as ChapterData);
  const [newCoverUrl, setNewCoverUrl] = useState<string | null>(null);
  const [coverSource, setCoverSource] = useState<File | null>(null);
  const [newVideoUrl, setNewVideoUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const videoTransfer = useRef<{ cancel(): void } | null>(null);
  const [canCancelVideo, setCanCancelVideo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  // 转码状态管理
  const [transcodingTaskId, setTranscodingTaskId] = useState<string>(chapter?.transcoding_task_id || '');
  const [transcodingStatus, setTranscodingStatus] = useState<string>(chapter?.transcoding_status || 'FINISH');

  // 文件输入引用
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  // 当chapter变化时更新表单数据
  useEffect(() => {
    if (chapter) {
      setFormData(chapter);
      setOriginalFormData(chapter); // 保存原始数据用于比较
      setCoverSource(null);
      setNewCoverUrl(null);
      setNewVideoUrl(null);
      setUploadProgress(0);
      setErrors({}); // 重置错误信息
      setIsSaving(false);
      // 更新转码状态相关变量
      setTranscodingTaskId(chapter.transcoding_task_id || '');
      setTranscodingStatus(chapter.transcoding_status || 'FINISH');
    }
  }, [chapter]);

  useEffect(() => {
    if (!isOpen || !coverSource) return;
    const controller = new AbortController();
    void extractVideoFirstFrame(coverSource, controller.signal).then(image => {
      if (image && !controller.signal.aborted) setNewCoverUrl(image);
    });
    return () => controller.abort();
  }, [isOpen, coverSource]);

  // 组件卸载时清理内存
  useEffect(() => {
    return () => {
      if (newVideoUrl && newVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(newVideoUrl);
      }
    };
  }, [newVideoUrl]);

  // 条件渲染：确保只有在isOpen和chapter都有效的情况下才渲染
  if (!isOpen || !chapter) {
    return null;
  }

  // 处理表单输入变化
  const handleInputChange = (field: keyof ChapterData, value: string | number) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));

    // 清除相关字段的错误
    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  // 处理封面上传
  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 验证文件类型
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      alert('请上传JPG、PNG或WebP格式的图片');
      return;
    }

    // 验证文件大小（10MB）
    if (file.size > 10 * 1024 * 1024) {
      alert('图片大小不能超过10MB');
      return;
    }

    // 这里只是预览功能，实际上传逻辑需要根据后端API调整
    setCoverSource(null);
    const reader = new FileReader();
    reader.onloadstart = () => {
      setIsUploading(true);
      setUploadProgress(0);
    };
    reader.onprogress = (e) => {
      if (e.lengthComputable) {
        setUploadProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    reader.onloadend = () => {
      setNewCoverUrl(reader.result as string);
      setIsUploading(false);
      setUploadProgress(100);
    };
    reader.onerror = () => {
      alert('图片读取失败，请重新选择');
      setIsUploading(false);
    };
    reader.readAsDataURL(file);

    // 重置input，允许重新选择同一文件
    e.target.value = '';
  };

  // 获取上传签名
  const fetchUploadSignature = async () => {
    try {
      const response = await fetch("/api/tencent/upload-signature", {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({chapterId: chapter?.id})
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "获取上传签名失败");
      }
      uploadIdRef.current = result.uploadId;
      return result.signature as string;
    } catch (error) {
      console.error('获取上传签名失败:', error);
      throw error;
    }
  };

  // 刷新媒体信息
  const refreshMediaInfo = async (fileId: string) => {
    try {
      const response = await fetch(`/api/tencent/media-info?fileId=${fileId}&uploadId=${uploadIdRef.current}`);
      if (!response.ok) {
        throw new Error(`获取媒体信息失败: ${response.status}`);
      }
      const data = await response.json();
      return data;
    } catch (error) {
      console.error('刷新媒体信息失败:', error);
      return null;
    }
  };

  // 处理视频上传
  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 验证文件类型
    const ALLOWED_VIDEO_EXTENSIONS = [
      'wmv', 'rm', 'mov', 'mpeg', 'mp4', '3gp', 'flv', 'avi', 'rmvb', 'ts',
      'asf', 'mpg', 'webm', 'mkv', 'm3u8', 'wm', 'asx', 'ram', 'mpe', 'vob',
      'dat', 'mp4v', 'm4v', 'f4v', 'mxf', 'qt', 'ogg'
    ];
    const fileExtension = file.name.split('.').pop()?.toLowerCase();
    if (!fileExtension || !ALLOWED_VIDEO_EXTENSIONS.includes(fileExtension)) {
      alert("请上传以下格式的视频：WMV、RM、MOV、MPEG、MP4、3GP、FLV、AVI、RMVB、TS、ASF、MPG、WEBM、MKV、M3U8、WM、ASX、RAM、MPE、VOB、DAT、MP4V、M4V、F4V、MXF、QT、OGG");
      return;
    }

    // 验证文件格式（已移除 200MB 大小限制）

    setIsUploading(true);
    setUploadProgress(0);
    let transfer: { cancel(): void } | undefined;

    try {
      const TcVod = (await import("vod-js-sdk-v6")).default;
      const tcVod = new TcVod({ getSignature: fetchUploadSignature });
      const uploader = tcVod.upload({ mediaFile: file, mediaName: file.name });
      transfer = uploader;
      videoTransfer.current = uploader;
      // 监听上传进度
      uploader.on("media_progress", (info: { percent: number }) => {
        if (videoTransfer.current !== uploader) return;
        setCanCancelVideo(true);
        setUploadProgress(Math.min(99, Math.round((info.percent || 0) * 100)));
      });

      // 等待上传完成，获取临时播放地址
      const result = await uploader.done();

      if (videoTransfer.current !== uploader) return;
      setCanCancelVideo(false);
      setUploadProgress(100);
      setTranscodingTaskId(result.fileId);
      // 设置转码状态
      setTranscodingStatus('PROCESSING');

      // 先设置为临时URL，用于立即显示
      if (result.video?.url) {
        setNewVideoUrl(result.video.url);
        console.log('视频上传成功，临时播放地址:', result.video.url);
      }

      // 已在上传时指定任务流，无需额外触发转码处理
      console.log('视频已指定transcodeMP4任务流，等待自动转码完成');

      // 刷新媒体信息，获取正式云点播URL
      const mediaInfoResult = await refreshMediaInfo(result.fileId);

      // 添加详细日志，调试媒体信息数据结构
      console.log('mediaInfoResult:', mediaInfoResult);
      console.log('mediaInfoResult.MediaInfoSet:', mediaInfoResult?.MediaInfoSet);

      // 检查是否包含MediaInfoSet
      if (mediaInfoResult && Array.isArray(mediaInfoResult.MediaInfoSet) && mediaInfoResult.MediaInfoSet.length > 0) {
        const mediaInfo = mediaInfoResult.MediaInfoSet[0];
        console.log('mediaInfo:', mediaInfo);
        console.log('mediaInfo.PlayInfoSet:', mediaInfo.PlayInfoSet);

        // 检查是否包含PlayInfoSet
        if (Array.isArray(mediaInfo.PlayInfoSet) && mediaInfo.PlayInfoSet.length > 0) {
          const playInfo = mediaInfo.PlayInfoSet[0];
          console.log('playInfo:', playInfo);
          console.log('playInfo.Url:', playInfo.Url);

          if (playInfo.Url) {
            const formalUrl = playInfo.Url;
            setNewVideoUrl(formalUrl);
            console.log('获取到正式云点播URL，更新newVideoUrl:', formalUrl);
          } else {
            console.warn('未获取到正式云点播URL，playInfo.Url为空');
          }
        } else {
          console.warn('未获取到正式云点播URL，PlayInfoSet不存在或为空');
        }
      } else {
        console.warn('未获取到正式云点播URL，MediaInfoSet不存在或为空');
      }

      setCoverSource(file);
    } catch (error) {
      if (transfer && videoTransfer.current !== transfer) return;
      alert(`视频上传失败：${describeVodUploadError(error)}`);
      // 重置转码状态
      setTranscodingStatus('FINISH');
      setTranscodingTaskId('');
    } finally {
      if (!transfer || videoTransfer.current === transfer) {
        videoTransfer.current = null;
        setCanCancelVideo(false);
        setIsUploading(false);
        setUploadProgress(0);
        if (videoFileInputRef.current) videoFileInputRef.current.value = '';
      }
    }
  };

  // 验证表单
  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.title.trim()) {
      newErrors.title = '章节课程标题不能为空';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 检查是否有内容变化
  const hasChanges = () => {
    // 比较表单字段
    if (formData.title !== originalFormData.title ||
      formData.description !== originalFormData.description ||
      newCoverUrl !== null ||
      newVideoUrl !== null) {
      return true;
    }
    return false;
  };

  // 处理取消
  const handleCancel = () => {
    // 如果有未保存的更改，显示确认对话框
    if (hasChanges()) {
      if (window.confirm('您有未保存的更改，确定要取消吗？')) {
        onClose();
      }
    } else {
      onClose();
    }
  };

  // 处理保存
  const handleSave = async () => {
    // 验证表单
    if (!validateForm()) {
      return;
    }

    // 防止上传中保存
    if (isUploading) {
      alert('请等待文件上传完成后再保存');
      return;
    }

    // 设置保存中状态
    setIsSaving(true);

    try {
      // 只保存修改的字段，不保存未修改的字段
      const updateData: Partial<ChapterData> = {
        title: formData.title,
        description: formData.description
      };

      // 如果有新的封面，更新封面URL
      if (newCoverUrl) {
        updateData.cover_image_url = newCoverUrl;
      }

      // 如果有新的视频，更新视频URL和转码状态
      if (newVideoUrl) {
        updateData.video_url = newVideoUrl;
        // 添加转码状态和任务ID到保存数据
        updateData.transcoding_status = transcodingStatus;
        // 确保transcoding_task_id不为空
        updateData.uploadId = uploadIdRef.current;
        updateData.transcoding_task_id = transcodingTaskId || `edit_${Date.now()}_fallback`;
      }

      // 调用保存回调
      await onSave(updateData);
    } catch (error) {
      console.error('保存失败:', error);
      alert('保存失败，请稍后重试');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-800 text-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto relative">
        {/* 关闭按钮 */}
        <button
          onClick={handleCancel}
          disabled={isUploading || isSaving}
          className="absolute top-3 right-3 bg-slate-800 rounded-full p-1 shadow-lg text-slate-300 z-10 hover:bg-slate-700 transition-colors"
        >
          ✕
        </button>

        <form className="rounded-xl bg-slate-800 p-6 shadow-lg transition-all duration-300">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-white">编辑视频信息</h2>
            {/* <p className="text-sm text-slate-400 mt-1">修改章节课程信息，将同步到 Supabase 的 course_chapters 表。</p> */}
          </div>

          <div className="space-y-5">
            {/* 视频标题和封面图 */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">视频标题 <span className="text-red-400">*</span></label>
                <input
                  className={`w-full rounded-lg border border-slate-600 bg-slate-700 px-4 py-2.5 text-white placeholder:text-slate-400 focus:outline-none transition-all ${errors.title ? 'border-red-600 focus:border-red-600 focus:ring-1 focus:ring-red-600' : 'border-slate-600 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'}`}
                  placeholder="第1课：AI 产品设计基础"
                  value={formData.title}
                  onChange={(e) => handleInputChange('title', e.target.value)}
                />
                {errors.title && (
                  <p className="text-xs text-red-400 mt-1">{errors.title}</p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">视频封面图</label>
                <div className="flex gap-4 w-full">
                  {/* 原有封面 */}
                  <div className="flex-1 rounded-lg border border-slate-600 overflow-hidden">
                    <div className="p-3 bg-slate-700 border-b border-slate-600">
                      <p className="text-sm text-white font-medium">视频原封面</p>
                    </div>
                    <div className="aspect-video bg-slate-700 flex items-center justify-center p-4">
                      {formData.cover_image_url ? (
                        <Image
                          unoptimized
                          width={640}
                          height={360}
                          src={formData.cover_image_url}
                          alt="视频原封面"
                          className="w-full h-full object-cover rounded"
                        />
                      ) : (
                        <p className="text-slate-400 text-sm">暂无封面</p>
                      )}
                    </div>
                  </div>

                  {/* 新封面 */}
                  <div className="flex-1 rounded-lg border border-slate-600 overflow-hidden">
                    <div className="p-3 bg-slate-700 border-b border-slate-600">
                      <p className="text-sm text-white font-medium">新视频封面预览</p>
                    </div>
                    <div className="aspect-video flex flex-col items-center justify-center bg-slate-700 p-4">
                      {isUploading && uploadProgress < 100 ? (
                        <div className="text-center w-full">
                          <p className="text-white text-sm mb-2">上传中...</p>
                          <div className="w-full bg-slate-600 rounded-full h-2.5">
                            <div
                              className="bg-blue-500 h-2.5 rounded-full transition-all duration-300 ease-in-out"
                              style={{ width: `${uploadProgress}%` }}
                            ></div>
                          </div>
                          <p className="text-xs text-slate-300 mt-2">{uploadProgress}%</p>
                        </div>
                      ) : newCoverUrl ? (
                        <div className="relative w-full h-full">
                          <Image
                            unoptimized
                            width={640}
                            height={360}
                            src={newCoverUrl}
                            alt="新视频封面预览"
                            className="w-full h-full object-cover rounded"
                          />
                          <button
                            className="absolute top-2 right-2 bg-black bg-opacity-50 text-white p-1 rounded-full hover:bg-opacity-70 transition-all"
                            onClick={() => setNewCoverUrl(null)}
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div className="text-center">
                          <input
                            ref={coverFileInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleCoverUpload}
                          />
                          <p
                            className="text-slate-400 text-sm cursor-pointer hover:text-blue-400 transition-colors duration-200 active:scale-95"
                            onClick={() => coverFileInputRef.current?.click()}
                          >
                            点击选择图片
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 视频描述 */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">视频描述</label>
              <textarea
                className="w-full rounded-lg border border-slate-600 bg-slate-700 px-4 py-2.5 text-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none transition-all min-h-[100px] resize-y"
                placeholder="请输入视频描述"
                value={formData.description || ''}
                onChange={(e) => handleInputChange('description', e.target.value)}
              />
            </div>

            {/* 视频文件 */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">视频文件</label>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* 左侧：原有视频 */}
                <div className="rounded-lg border border-slate-600 overflow-hidden">
                  <div className="p-3 bg-slate-700 border-b border-slate-600">
                    <p className="text-sm text-white font-medium">原有视频</p>
                  </div>
                  {formData.video_url ? (
                    <div className="p-4">
                      <video
                        src={formData.video_url}
                        controls
                        className="w-full aspect-video object-contain bg-black rounded"
                        poster={formData.cover_image_url || ''}
                      />
                      <p className="text-xs text-slate-400 mt-2 break-all">
                        {formData.video_url}
                      </p>
                    </div>
                  ) : (
                    <div className="aspect-video bg-slate-700 flex items-center justify-center p-4">
                      <p className="text-slate-400 text-sm">暂无视频</p>
                    </div>
                  )}
                </div>

                {/* 右侧：新视频 */}
                <div className="rounded-lg border border-slate-600 overflow-hidden">
                  <div className="p-3 bg-slate-700 border-b border-slate-600">
                    <p className="text-sm text-white font-medium">新视频预览</p>
                  </div>
                  {newVideoUrl ? (
                    <div className="p-4">
                      <div className="relative">
                        <video
                          src={newVideoUrl}
                          controls
                          className="w-full aspect-video object-contain bg-black rounded"
                          poster={newCoverUrl || formData.cover_image_url || ''}
                        />
                        <button
                          className="absolute top-2 right-2 bg-black bg-opacity-50 text-white p-1 rounded-full hover:bg-opacity-70 transition-all"
                          onClick={() => {
                            URL.revokeObjectURL(newVideoUrl);
                            setCoverSource(null);
                            setNewVideoUrl(null);
                          }}
                        >
                          ✕
                        </button>
                      </div>
                      <p role="status" className="mt-2 text-xs text-green-300">视频已上传，保存后可在章节列表查看转码进度。</p>
                      <p className="text-xs text-slate-400 mt-2 break-all">
                        {newVideoUrl.length > 50 ? newVideoUrl.substring(0, 50) + '...' : newVideoUrl}
                      </p>
                    </div>
                  ) : (
                    <div className="aspect-video flex flex-col items-center justify-center bg-slate-700 p-4">
                      <input
                        ref={videoFileInputRef}
                        type="file"
                        accept="video/*,.wmv,.rm,.mov,.mpeg,.mp4,.3gp,.flv,.avi,.rmvb,.ts,.asf,.mpg,.webm,.mkv,.m3u8,.wm,.asx,.ram,.mpe,.vob,.dat,.mp4v,.m4v,.f4v,.mxf,.qt,.ogg"
                        className="hidden"
                        onChange={handleVideoUpload}
                      />
                      {isUploading ? (
                        <div className="text-center w-full">
                          <p className="text-white text-sm mb-2">上传中...</p>
                          <div className="w-full bg-slate-600 rounded-full h-2.5">
                            <div
                              className="bg-blue-500 h-2.5 rounded-full transition-all duration-300 ease-in-out"
                              style={{ width: `${uploadProgress}%` }}
                            ></div>
                          </div>
                          <p className="text-xs text-slate-300 mt-2">{uploadProgress}%</p>
                          {canCancelVideo && (
                            <button type="button" className="mt-4 text-xs text-blue-400 hover:underline" onClick={() => {
                              videoTransfer.current?.cancel();
                              videoTransfer.current = null;
                              setCanCancelVideo(false);
                              setIsUploading(false);
                              setUploadProgress(0);
                              if (videoFileInputRef.current) videoFileInputRef.current.value = '';
                            }}>取消上传</button>
                          )}
                        </div>
                      ) : (
                        <p
                          className="text-slate-400 text-sm cursor-pointer hover:text-blue-400 transition-colors duration-200 active:scale-95"
                          onClick={() => videoFileInputRef.current?.click()}
                        >
                          点击选择新视频文件
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 操作按钮 */}
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={handleCancel}
                disabled={isSaving || isUploading}
                className={`rounded-lg border border-slate-600 bg-slate-700 px-5 py-2.5 font-medium text-white transition-all duration-300 ${isSaving ? 'border-slate-700 bg-slate-800 text-slate-500 cursor-not-allowed' : 'border-slate-600 hover:bg-slate-600'}`}
              >
                取消
              </button>
              <button
                type="button"
                disabled={isSaving || isUploading}
                className={`rounded-lg py-2.5 px-5 font-medium text-white transition-all duration-300 shadow-md ${isSaving || isUploading ? 'bg-blue-600 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 hover:shadow-lg'}`}
                onClick={handleSave}
              >
                {isSaving ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    保存中...
                  </span>
                ) : (
                  '保存修改'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ChapterEditModal;
