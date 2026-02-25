"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';

// 定义章节数据类型
interface ChapterData {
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
  const [formData, setFormData] = useState<ChapterData>(chapter || {} as ChapterData);
  const [originalFormData, setOriginalFormData] = useState<ChapterData>(chapter || {} as ChapterData);
  const [newCoverUrl, setNewCoverUrl] = useState<string | null>(null);
  const [newVideoUrl, setNewVideoUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  // 转码状态管理
  const [transcodingTaskId, setTranscodingTaskId] = useState<string>(chapter?.transcoding_task_id || '');
  const [transcodingStatus, setTranscodingStatus] = useState<string>(chapter?.transcoding_status || 'FINISH');
  const [newVideoIsMp4, setNewVideoIsMp4] = useState<boolean>(chapter?.video_url?.toLowerCase().endsWith('.mp4') || true);
  
  // 文件输入引用
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  // 当chapter变化时更新表单数据
  useEffect(() => {
    if (chapter) {
      setFormData(chapter);
      setOriginalFormData(chapter); // 保存原始数据用于比较
      setNewCoverUrl(null);
      setNewVideoUrl(null);
      setUploadProgress(0);
      setErrors({}); // 重置错误信息
      setIsSaving(false);
      // 更新转码状态相关变量
      setTranscodingTaskId(chapter.transcoding_task_id || '');
      setTranscodingStatus(chapter.transcoding_status || 'FINISH');
      setNewVideoIsMp4(chapter.video_url?.toLowerCase().endsWith('.mp4') || true);
    }
  }, [chapter]);

  // 从视频文件中提取第一帧作为封面图片
  const extractVideoFirstFrame = useCallback(async (videoFile: File): Promise<string | null> => {
    return new Promise((resolve) => {
      console.log('开始提取视频首帧，文件名:', videoFile.name, '大小:', videoFile.size, '字节');
      
      // 创建视频元素
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous'; // 处理跨域问题
      video.preload = 'auto'; // 预加载所有数据
      video.muted = true; // 静音播放，避免自动播放限制
      video.playsInline = true; // 内联播放
      
      // 使用URL.createObjectURL创建视频的临时URL
      const videoUrl = URL.createObjectURL(videoFile);
      console.log('创建视频临时URL成功:', videoUrl);
      
      // 设置超时时间（10秒，增加超时时间以适应生产环境）
      const timeoutId = setTimeout(() => {
        console.error('提取视频首帧超时，已超过10秒');
        video.pause();
        video.src = '';
        URL.revokeObjectURL(videoUrl);
        resolve(null);
      }, 10000);
      
      // 监听视频加载开始事件
      video.onloadstart = () => {
        console.log('视频开始加载');
      };
      
      // 监听视频加载进度事件
      video.onprogress = (event) => {
        if (event.total) {
          const progress = (event.loaded / event.total) * 100;
          console.log('视频加载进度:', progress.toFixed(2), '%');
        }
      };
      
      // 监听视频可以播放事件
      video.oncanplay = () => {
        console.log('视频可以播放了');
        // 尝试将视频定位到0.1秒，避免第一帧可能是黑色的情况
        video.currentTime = Math.min(0.1, video.duration / 2);
      };
      
      // 监听视频定位完成事件
      video.onseeked = () => {
        console.log('视频定位完成，当前时间:', video.currentTime, '秒');
        // 现在视频已经定位到指定时间，可以绘制帧了
        try {
          // 创建画布元素
          const canvas = document.createElement('canvas');
          
          // 设置画布尺寸与视频尺寸相同
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          console.log('视频尺寸:', canvas.width, 'x', canvas.height);
          
          // 在画布上绘制视频帧
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            
            // 检查绘制的图像是否全黑
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
            let isBlack = true;
            let pixelCount = 0;
            let nonBlackPixelCount = 0;
            
            for (let i = 0; i < data.length; i += 4) {
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              pixelCount++;
              // 如果有任何一个像素不是黑色（RGB值大于10），则不是全黑图像
              if (r > 10 || g > 10 || b > 10) {
                nonBlackPixelCount++;
                isBlack = false;
                break;
              }
            }
            
            console.log('黑色像素检测结果: 总像素数:', pixelCount, '非黑色像素数:', nonBlackPixelCount, '是否全黑:', isBlack);
            
            if (isBlack) {
              console.warn('提取的帧是黑色的，尝试定位到0.5秒');
              // 如果是黑色，尝试定位到0.5秒
              video.currentTime = Math.min(0.5, video.duration / 2);
              return; // 等待下一次seeked事件
            }
            
            // 将画布内容转换为base64编码的图片数据URL
            const imageDataUrl = canvas.toDataURL('image/jpeg', 0.8);
            console.log('成功提取视频帧，尺寸:', canvas.width, 'x', canvas.height, '数据URL长度:', imageDataUrl.length, '字符');
            
            // 释放视频资源
            clearTimeout(timeoutId);
            video.pause();
            video.src = '';
            URL.revokeObjectURL(videoUrl);
            
            resolve(imageDataUrl);
          } else {
            console.error('无法获取画布上下文');
            clearTimeout(timeoutId);
            video.pause();
            video.src = '';
            URL.revokeObjectURL(videoUrl);
            resolve(null);
          }
        } catch (error) {
          console.error('提取视频首帧失败:', error instanceof Error ? error.message : error);
          clearTimeout(timeoutId);
          video.pause();
          video.src = '';
          URL.revokeObjectURL(videoUrl);
          resolve(null);
        }
      };
      
      // 监听视频播放事件
      video.onplay = () => {
        console.log('视频开始播放');
      };
      
      // 监听视频暂停事件
      video.onpause = () => {
        console.log('视频暂停');
      };
      
      // 监听视频结束事件
      video.onended = () => {
        console.log('视频播放结束');
      };
      
      // 监听视频加载错误事件
      video.onerror = (event) => {
        console.error('视频加载失败，事件:', event, '错误代码:', video.error?.code, '错误消息:', video.error?.message);
        clearTimeout(timeoutId);
        video.pause();
        video.src = '';
        URL.revokeObjectURL(videoUrl);
        resolve(null);
      };
      
      // 设置视频源并加载
      try {
        video.src = videoUrl;
        console.log('设置视频源成功');
        
        // 尝试播放视频，以确保视频能够正确加载
        const playPromise = video.play();
        if (playPromise !== undefined) {
          playPromise.then(() => {
            console.log('视频播放成功');
          }).catch((error) => {
            console.warn('视频自动播放失败（可能是浏览器限制），但继续尝试提取帧:', error instanceof Error ? error.message : error);
            // 即使自动播放失败，也要继续尝试提取帧
          });
        }
      } catch (error) {
        console.error('设置视频源或播放失败:', error instanceof Error ? error.message : error);
        clearTimeout(timeoutId);
        video.src = '';
        URL.revokeObjectURL(videoUrl);
        resolve(null);
      }
    });
  }, []);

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
        const newErrors = {...prev};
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
      const response = await fetch("/api/tencent/upload-signature");
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "获取上传签名失败");
      }
      return result.signature as string;
    } catch (error) {
      console.error('获取上传签名失败:', error);
      throw error;
    }
  };
  
  // 刷新媒体信息
  const refreshMediaInfo = async (fileId: string) => {
    try {
      const response = await fetch(`/api/tencent/media-info?fileId=${fileId}`);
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

    // 验证文件大小（200MB）
    if (file.size > 200 * 1024 * 1024) {
      alert('视频大小不能超过200MB');
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);

    try {
      // 步骤1: 格式判断
      const isMp4 = file.name.toLowerCase().endsWith('.mp4');
      console.log('视频格式判断结果:', isMp4 ? 'MP4 (直传)' : '其他格式 (需转码)');
      
      // 保存视频格式信息
      setNewVideoIsMp4(isMp4);
      
      // 使用腾讯云点播SDK上传
      const TcVod = (await import("vod-js-sdk-v6")).default;
      const tcVod = new TcVod({
        getSignature: fetchUploadSignature,
      });
      
      // 步骤2: 根据格式选择上传策略
      const procedureParam = isMp4 ? undefined : 'transcodeMP4';
      
      // 生成唯一SessionContext作为回调匹配标识
      const sessionContext = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
      console.log('章节编辑视频上传配置:', {
        fileName: file.name,
        fileType: file.type,
        isMp4,
        procedure: procedureParam,
        sessionContext
      });
      
      const uploader = tcVod.upload({
        mediaFile: file,
        mediaName: file.name,
        // 非MP4格式使用转码任务流
        procedure: procedureParam, // 转码任务流模板，输出720p MP4
        SessionContext: sessionContext, // 用于回调匹配的唯一标识
        sessionContext: sessionContext, // 用于回调匹配的唯一标识
      } as any);
      
      // 监听上传进度
      uploader.on("media_progress", (info: { percent: number }) => {
        setUploadProgress(Math.round((info.percent || 0) * 100));
      });
      
      // 等待上传完成，获取临时播放地址
      const result = await uploader.done();
      
      // 保存转码任务ID，优先使用腾讯云返回的fileId，其次使用sessionContext
      // fileId是腾讯云媒体文件的唯一标识，用于后续查询媒体信息
      const finalTranscodingTaskId = result.fileId || sessionContext || `edit_${Date.now()}_fallback`;
      setTranscodingTaskId(finalTranscodingTaskId);
      // 设置转码状态
      setTranscodingStatus(isMp4 ? 'FINISH' : 'PROCESSING');
      
      // 先设置为临时URL，用于立即显示
      if (result.video?.url) {
        setNewVideoUrl(result.video.url);
        console.log('视频上传成功，临时播放地址:', result.video.url);
      }
      
      // 非MP4格式已在上传时指定了任务流，无需额外触发转码处理
      if (!isMp4) {
        console.log('非MP4格式视频，已在上传时指定了transcodeMP4任务流，等待自动转码完成');
      }
      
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
      
      // 自动提取视频第一帧作为封面
      extractVideoFirstFrame(file).then((imageDataUrl) => {
        if (imageDataUrl) {
          console.log('成功自动提取视频首帧作为封面图片');
          setNewCoverUrl(imageDataUrl);
        } else {
          console.warn('未能提取视频首帧，将使用默认封面或用户手动上传');
        }
      }).catch((error) => {
        console.error('提取视频首帧过程中发生异常:', error);
      });
      
    } catch (error) {
      console.error('视频上传失败:', error);
      alert('视频上传失败，请重试');
      // 重置转码状态
      setTranscodingStatus('FINISH');
      setTranscodingTaskId('');
      setNewVideoIsMp4(true);
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
      
      // 重置input
      if (videoFileInputRef.current) {
        videoFileInputRef.current.value = '';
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
        updateData.transcoding_task_id = transcodingTaskId || `edit_${Date.now()}_fallback`;
      }

      // 调用保存回调
      await onSave(updateData);
      onClose();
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
          onClick={onClose}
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
                        <img 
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
                          <img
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
                              setNewVideoUrl(null);
                            }}
                          >
                            ✕
                          </button>
                        </div>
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
                            <button 
                              className="mt-4 text-xs text-blue-400 hover:underline"
                              onClick={() => {
                                setIsUploading(false);
                                setUploadProgress(0);
                              }}
                            >
                              取消上传
                            </button>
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
                  disabled={isSaving}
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