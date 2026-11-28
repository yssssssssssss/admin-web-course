"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useEffect, useRef } from "react";
import Image from 'next/image';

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

// 定义章节信息类型
export type ChapterData = {
  id: string;
  title: string;
  description: string;
  cover_image_url: string;
  video_url: string;
  chapter_number: number;
  category_id: string;
  chapters_category?: string;
  chapters_sort?: number;
  transcoding_status?: string;
  transcoding_task_id?: string;
  transcoding_error?: string | null;
  class_name?: string;
};

// 定义弹窗属性接口
export interface VideoEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapter: ChapterData | null;
  courseInfo?: CourseInfo;
  onSuccess?: (data: any) => void;
}

export function VideoEditModal({
  isOpen,
  onClose,
  chapter,
  courseInfo,
  onSuccess
}: VideoEditModalProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [coverUploading, setCoverUploading] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [vodFileId, setVodFileId] = useState("");
  const [playbackUrl, setPlaybackUrl] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [state, setState] = useState<UploadState>("idle");
  const [videoUrlChanged, setVideoUrlChanged] = useState(false);
  
  // 添加文件输入框的引用，用于重置文件输入
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const [sessionUser, setSessionUser] = useState<{userId: string} | null>(null);
  
  // 使用传入的courseInfo或默认值
  const currentCourseInfo = courseInfo || {
    title: "",
    description: "",
    cover_image: ""
  };
  const isRemoteCoverImage = /^https?:\/\//.test(coverImage);

  const disabled = useMemo(() => state !== "idle", [state]);

  // 当弹窗打开且有章节数据时，填充表单
  useEffect(() => {
    if (isOpen && chapter) {
      setTitle(chapter.title || "");
      setDescription(chapter.description || "");
      setCoverImage(chapter.cover_image_url || "");
      setPlaybackUrl(chapter.video_url || "");
      setVideoFile(null);
      setVideoUrlChanged(false);
      fetchSession();
    }
  }, [isOpen, chapter]);

  const fetchSession = useCallback(async () => {
    try {
      console.log('开始获取用户会话信息');
      const response = await fetch("/api/user/session");
      
      if (!response.ok) {
        console.error(`获取用户会话失败，状态码: ${response.status}`);
        setSessionUser(null);
        return;
      }
      
      const data = await response.json();
      console.log('获取用户会话成功:', data);
      
      if (data.user && typeof data.user === 'object') {
        setSessionUser({ userId: data.user.id || data.user.userId || 'unknown' });
      } else {
        console.warn('用户会话数据格式不正确:', data);
        setSessionUser(null);
      }
    } catch (error) {
      console.error("获取用户信息过程中出错:", error);
      setSessionUser(null);
    }
  }, []);

  const uploadIdRef = useRef('');
  const fetchUploadSignature = useCallback(async () => {
    try {
      console.log('开始获取上传签名');
      const response = await fetch("/api/tencent/upload-signature", {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({chapterId: chapter?.id})
      });
      const data = await response.json();
      
      if (!response.ok) {
        const errorMsg = data.error || `获取上传签名失败，状态码: ${response.status}`;
        console.error(errorMsg);
        throw new Error(errorMsg);
      }
      
      if (!data.signature || typeof data.signature !== 'string') {
        const errorMsg = "获取的签名格式不正确或为空";
        console.error(errorMsg, data);
        throw new Error(errorMsg);
      }
      
      console.log('获取上传签名成功');
      uploadIdRef.current = data.uploadId;
      return data.signature;
    } catch (error) {
      console.error('获取上传签名过程中出错:', error);
      throw error;
    }
  }, [chapter?.id]);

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
      
      if (info.mediaUrl) setPlaybackUrl(info.mediaUrl);
      if (info.coverUrl) setCoverImage(info.coverUrl);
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
      const res = await fetch(`/api/cos/upload-cover?chapterId=${encodeURIComponent(chapter?.id || '')}`, { method: "POST", body: form });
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
  }, [chapter?.id]);

  // 不再需要自动预览封面图片，移除预览功能
  const handleCoverPreview = useCallback((file: File) => {
    // 仅加载图片数据但不显示预览弹窗
    const reader = new FileReader();
    reader.onloadend = () => {
      setPreviewImageUrl(reader.result as string);
      // 移除自动显示预览弹窗
    };
    reader.readAsDataURL(file);
  }, []);

  // 处理视频编辑和保存
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    
    // 重置错误状态
    setValidationError(null);
    setStatusMessage("");
    
    // 验证必填字段
    if (!title.trim()) {
      setValidationError("请输入视频标题");
      return;
    }
    
    if (!chapter) {
      setValidationError("缺少章节数据");
      return;
    }
    
    try {
      let finalPlaybackUrl = playbackUrl;
      let finalVodFileId = vodFileId;
      const sessionContext = ''; // 声明sessionContext变量，确保在所有情况下都能访问
      
      // 如果用户选择了新的视频文件，则上传
      if (videoFile) {
        // 验证视频文件格式
        const ALLOWED_VIDEO_EXTENSIONS = [
          'wmv', 'rm', 'mov', 'mpeg', 'mp4', '3gp', 'flv', 'avi', 'rmvb', 'ts',
          'asf', 'mpg', 'webm', 'mkv', 'm3u8', 'wm', 'asx', 'ram', 'mpe', 'vob',
          'dat', 'mp4v', 'm4v', 'f4v', 'mxf', 'qt', 'ogg'
        ];
        const fileExtension = videoFile.name.split('.').pop()?.toLowerCase();
        if (!fileExtension || !ALLOWED_VIDEO_EXTENSIONS.includes(fileExtension)) {
          setValidationError("请上传以下格式的视频：WMV、RM、MOV、MPEG、MP4、3GP、FLV、AVI、RMVB、TS、ASF、MPG、WEBM、MKV、M3U8、WM、ASX、RAM、MPE、VOB、DAT、MP4V、M4V、F4V、MXF、QT、OGG");
          return;
        }
        
        setState("uploading");
        setStatusMessage("正在准备上传...");
        setUploadProgress(0);
        
        // 步骤1: 格式判断
        const isMp4 = videoFile.name.toLowerCase().endsWith('.mp4');
        console.log('视频格式判断结果:', isMp4 ? 'MP4 (标准转码)' : '其他格式 (需转码)');
        
        // 使用腾讯云点播SDK上传
        const TcVod = (await import("vod-js-sdk-v6")).default;
        const tcVod = new TcVod({
          getSignature: fetchUploadSignature,
        });
        
        // 步骤2: 所有视频统一走标准转码，避免高码率源片直接入库
        const procedureParam = 'transcodeMP4';
        
        // 生成唯一SessionContext作为回调匹配标识
        const sessionContext = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
        console.log('视频编辑上传配置:', {
          fileName: videoFile.name,
          fileType: videoFile.type,
          isMp4,
          procedure: procedureParam,
          sessionContext
        });
        
        const uploader = tcVod.upload({
          mediaFile: videoFile,
          mediaName: title || videoFile.name,
          // 所有格式使用转码任务流
          procedure: procedureParam, // 转码任务流模板，输出720p MP4
          SessionContext: sessionContext, // 用于回调匹配的唯一标识（首字母大写，尝试匹配腾讯云API参数名称）
          sessionContext: sessionContext, // 用于回调匹配的唯一标识（首字母小写，兼容旧版本SDK）
        } as any);
        
        console.log('视频编辑上传SDK调用参数:', {
          mediaFile: videoFile.name,
          mediaName: title || videoFile.name,
          procedure: procedureParam,
          SessionContext: sessionContext,
          sessionContext: sessionContext
        });
        
        // 监听上传进度
        uploader.on("media_progress", (info: { percent: number }) => {
          setUploadProgress(Math.round((info.percent || 0) * 100));
          setStatusMessage(`正在上传视频文件... ${Math.round((info.percent || 0) * 100)}%`);
        });
        
        // 步骤3: 等待上传完成，获取临时播放地址
        setStatusMessage("上传中...");
        const result = await uploader.done();
        
        // 设置文件ID
        finalVodFileId = result.fileId;
        setVodFileId(finalVodFileId);
        
        // 步骤4: 秒级返回可播放地址
        if (result.video?.url) {
          finalPlaybackUrl = result.video.url;
          setPlaybackUrl(finalPlaybackUrl);
          console.log('视频上传成功，临时播放地址:', finalPlaybackUrl);
        }
        
        // 步骤5: 已在上传时指定任务流，无需额外触发转码处理
        console.log('视频已指定transcodeMP4任务流，等待自动转码完成');
        
        // 刷新媒体信息
        const mediaInfoResult = await refreshMediaInfo(result.fileId);
        
        // 检查是否获取媒体信息时出错
        if ('error' in mediaInfoResult) {
          console.warn('获取媒体信息出错，但继续完成上传流程:', mediaInfoResult.error);
          // 这里不抛出错误，而是允许上传流程继续完成
        } else if (mediaInfoResult.mediaUrl) {
          // 直接更新finalPlaybackUrl为正式URL，避免依赖异步状态更新
          finalPlaybackUrl = mediaInfoResult.mediaUrl;
          setPlaybackUrl(finalPlaybackUrl); // 同时更新状态，用于UI显示
          console.log('获取到正式云点播URL，更新finalPlaybackUrl:', finalPlaybackUrl);
        }
      }
      
      setState("saving");
      setStatusMessage("正在保存章节信息...");
      
      // 如果没有上传封面图片但有自动生成的预览图片，上传预览图片作为封面
      let finalCoverImage = coverImage;
      if (videoFile && !coverImage && previewImageUrl) {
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
      } else if (videoFile && !coverImage && !previewImageUrl) {
        console.log('没有封面图片，将使用默认封面');
      } else {
        console.log('使用用户手动上传的封面图片或原有封面');
      }
      
      // 保存章节信息到数据库
      try {
        // 确保有课程ID
        if (!currentCourseInfo.course_id) {
          throw new Error("缺少课程ID，无法保存章节");
        }
        
        // 构建章节数据
        const isMp4 = videoFile ? videoFile.name.toLowerCase().endsWith('.mp4') : chapter.video_url?.toLowerCase().endsWith('.mp4') || false;
        
        // 确保transcoding_task_id不为空
        // 优先使用sessionContext作为回调匹配标识，仅在上传新视频时生成
        const finalSessionContext = sessionContext || finalVodFileId || chapter.transcoding_task_id || `edit_${Date.now()}_fallback`;
        
        const chapterData = {
          title,
          description,
          cover_image_url: finalCoverImage,
          video_url: finalPlaybackUrl, // 使用最终确定的正式云点播URL
          class_name: currentCourseInfo.title || '未命名课程',
          uploadId: uploadIdRef.current,
          transcoding_task_id: vodFileId || finalSessionContext, // 保存用于回调匹配的标识，确保不为空
          transcoding_status: videoFile ? 'PROCESSING' : chapter.transcoding_status || 'FINISH'
        };
        
        console.log('保存编辑章节数据:', {
          ...chapterData,
          sessionContext: finalSessionContext,
          fileId: finalVodFileId,
          isMp4
        });
        
        // 验证关键字段
        if (!chapterData.transcoding_task_id) {
          console.error('章节数据验证失败: transcoding_task_id不能为空');
          throw new Error('章节数据验证失败: transcoding_task_id不能为空');
        }
        
        // 注意：当前组件不提供编辑chapters_category的功能，所以不需要处理这个字段的更新
        
        // 调用PUT接口更新章节其他信息
        const response = await fetch(`/api/courses/${currentCourseInfo.course_id}/chapters/${chapter.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(chapterData)
        });
        
        const saveResult = await response.json();
        if (!response.ok) {
          throw new Error(saveResult.error || "保存章节失败");
        }
        
        setStatusMessage("视频信息更新成功!");
        
        // 调用成功回调，包含保存的章节信息
        if (onSuccess) {
          onSuccess({
            fileId: finalVodFileId,
            title,
            description,
            coverImage,
            playbackUrl: finalPlaybackUrl,
            chapterId: chapter.id
          });
        }
      } catch (saveError) {
        console.error("保存章节信息失败:", saveError);
        setStatusMessage(`保存章节失败: ${saveError instanceof Error ? saveError.message : '未知错误'}`);
        // 即使保存失败，也调用回调，但传递错误信息
        if (onSuccess) {
          onSuccess({
            fileId: finalVodFileId,
            title,
            description,
            coverImage,
            playbackUrl: finalPlaybackUrl,
            error: saveError instanceof Error ? saveError.message : '保存章节失败'
          });
        }
      } finally {
        setState("idle");
      }
      
      // 关闭弹窗
      setTimeout(() => {
        onClose();
      }, 1500);
      
    } catch (error) {
      console.error("视频编辑失败:", error);
      setValidationError(error instanceof Error ? error.message : "视频编辑失败，请重试");
      setState("idle");
    }
  }, [title, description, coverImage, videoFile, fetchUploadSignature, refreshMediaInfo, currentCourseInfo.course_id, onSuccess, onClose, chapter, playbackUrl, vodFileId]);

  // 处理点击外部关闭弹窗
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(event.target as Node)) {
        onClose();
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
  }, [isOpen, onClose]);

  // 处理ESC键关闭弹窗
  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEsc);
    }

    return () => {
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  // 如果弹窗未打开，不渲染任何内容
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 animate-fade-in">
      <div 
        ref={modalRef}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto animate-scale-in"
      >
        {/* 弹窗头部 */}
        <div className="flex items-center justify-between p-6 border-b border-slate-300">
          <h2 className="text-xl font-bold text-slate-800">修改视频</h2>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-700 p-2 rounded-full hover:bg-slate-100 transition-all"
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
              <label className="text-sm font-medium text-slate-700">视频标题 <span className="text-red-500">*</span></label>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="w-full rounded-xl border border-slate-400 px-4 py-2.5 text-black focus:border-blue-500 focus:ring-2 focus:ring-blue-200 focus:outline-none transition-all duration-300 hover:border-slate-500"
                placeholder="输入章节课程标题"
                disabled={disabled}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">视频介绍</label>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="min-h-[100px] w-full rounded-xl border border-slate-400 px-4 py-2.5 text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 focus:outline-none transition-all duration-300 hover:border-slate-500 resize-y"
                placeholder="介绍本章节内容、学习要点等"
                disabled={disabled}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">视频封面图片</label>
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
                  className="border-2 border-dashed border-slate-400 px-6 py-10 text-center bg-slate-50 hover:border-blue-400 transition-all duration-300 cursor-pointer hover:shadow-md relative overflow-hidden"
                  onClick={(e) => {
                    // 确保点击div时触发input的点击事件
                    e.preventDefault();
                    if (coverFileInputRef.current && state === "idle") {
                      coverFileInputRef.current.click();
                    }
                  }}
                >
                  {/* 封面图片作为背景，铺满整个容器并置于底层 */}
                  {coverImage && (
                    <div className="absolute inset-0 z-0">
                      <Image
                        src={coverImage}
                        alt="视频封面"
                        fill
                        className="object-cover"
                        style={{ opacity: 0.6 }}
                        unoptimized={isRemoteCoverImage}
                      />
                    </div>
                  )}
                  
                  {/* 上传提示内容，保持在顶层 */}
                  <div className="relative z-10">
                    <svg className="w-12 h-12 mx-auto text-slate-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                    </svg>
                    <p className="text-slate-600 font-medium">点击或拖拽封面图片到此处上传（可选）</p>
                    <p className="text-xs text-slate-400 mt-2">支持 JPG、PNG、WebP 等常见图片格式</p>
                    
                    {/* 状态提示区域 */}
                    <div className="mt-3">
                      {coverImage ? (
                        <p className="text-sm text-blue-600 mb-2">
                          <svg className="inline w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          已上传封面图片
                        </p>
                      ) : previewImageUrl ? (
                        <p className="text-sm text-green-600 mb-2">
                          <svg className="inline w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          已自动生成视频封面
                        </p>
                      ) : videoFile && !coverImage ? (
                        <p className="text-sm text-yellow-600 mb-2">
                          <svg className="inline w-4 h-4 mr-1 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          正在自动生成视频封面...
                        </p>
                      ) : null}
                    </div>
                  </div>
                  {coverUploading && (
                    <p className="text-sm text-indigo-600 mt-3 flex items-center justify-center">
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
                <label className="text-sm font-medium text-slate-700">视频文件（可选，不选择则保持原有视频）</label>
                <div className="relative">
                  <input
                    ref={videoFileInputRef}
                    type="file"
                    accept="video/*,.wmv,.rm,.mov,.mpeg,.mp4,.3gp,.flv,.avi,.rmvb,.ts,.asf,.mpg,.webm,.mkv,.m3u8,.wm,.asx,.ram,.mpe,.vob,.dat,.mp4v,.m4v,.f4v,.mxf,.qt,.ogg"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) {
                        console.log('选择的视频文件:', file);
                        setVideoFile(file);
                        setVideoUrlChanged(true);
                        
                        // 自动提取视频第一帧作为封面图片
                        extractVideoFirstFrame(file).then((imageDataUrl) => {
                          if (imageDataUrl) {
                            console.log('成功自动提取视频首帧作为封面图片');
                            setPreviewImageUrl(imageDataUrl);
                          } else {
                            console.warn('未能提取视频首帧，将使用默认封面或用户手动上传');
                          }
                        }).catch((error) => {
                          console.error('提取视频首帧过程中发生异常:', error);
                        });
                      }
                    }}
                    className="w-full h-full opacity-0 absolute inset-0 cursor-pointer z-10"
                    disabled={state !== "idle"}
                  />
                <div 
                  className="border-2 border-dashed border-slate-400 px-6 py-10 text-center bg-slate-50 hover:border-blue-400 hover:bg-slate-100 transition-all duration-300 cursor-pointer hover:shadow-md"
                  onClick={(e) => {
                    // 确保点击div时触发input的点击事件
                    e.preventDefault();
                    if (videoFileInputRef.current && state === "idle") {
                      videoFileInputRef.current.click();
                    }
                  }}
                >
                  <svg className="w-12 h-12 mx-auto text-slate-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p className="text-slate-600 font-medium">点击或拖拽视频文件到此处上传（可选）</p>
                  <p className="text-xs text-slate-400 mt-2">允许上传的视频格式：WMV、RM、MOV、MPEG、MP4、3GP、FLV、AVI、RMVB、TS、ASF、MPG、WEBM、MKV、M3U8、WM、ASX、RAM、MPE、VOB、DAT、MP4V、M4V、F4V、MXF、QT、OGG</p>
                  {videoFile && (
                    <p className="text-sm text-blue-600 mt-3">已选择: {videoFile.name}</p>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                将通过腾讯云点播 JS SDK 上传，后台自动调用 ApplyUpload / DescribeMediaInfos 获取地址。
              </p>
            </div>

            {uploadProgress > 0 && (
              <div className="rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 p-5 border border-blue-100 shadow-sm animate-fade-in">
                <div className="flex justify-between items-center mb-3">
                  <p className="font-medium text-slate-700 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    上传进度
                  </p>
                  <p className="font-medium text-blue-600 flex items-center">
                    {uploadProgress.toFixed(0)}%
                    <svg className="w-5 h-5 ml-2 text-blue-500 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  </p>
                </div>
                <div className="w-full bg-white rounded-full h-2.5 shadow-inner overflow-hidden">
                  <div 
                    className="bg-gradient-to-r from-blue-400 to-indigo-500 h-full rounded-full transition-all duration-500 ease-in-out"
                    style={{ width: `${uploadProgress}%` }}
                  ></div>
                </div>
                <p className="mt-2 text-sm text-slate-500">
                  上传完成后会自动调用 DescribeMediaInfos 获取播放地址和封面。
                </p>
              </div>
            )}

            {validationError && (
              <div className="p-4 rounded-xl text-sm bg-red-50 text-red-600 border border-red-100 shadow-sm animate-fade-in">
                <div className="flex items-start">
                  <svg className="w-5 h-5 mr-2 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <p>{validationError}</p>
                </div>
              </div>
            )}

            {statusMessage && (
              <div className={`p-4 rounded-xl text-sm shadow-sm animate-fade-in flex items-start ${statusMessage.includes("失败") ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-blue-50 text-blue-600 border border-blue-100'}`}>
                {statusMessage.includes("失败") ? (
                  <svg className="w-5 h-5 mr-2 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5 mr-2 text-blue-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
                <p>{statusMessage}</p>
              </div>
            )}

            <div className="flex gap-4">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl bg-slate-200 py-3 font-medium text-slate-700 hover:bg-slate-300 transition-all duration-300 shadow-sm disabled:opacity-50 disabled:pointer-events-none"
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
                    : "保存更改"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
