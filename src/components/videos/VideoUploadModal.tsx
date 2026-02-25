"use client";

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
  fileId: string;
  title: string;
  description: string;
  coverImage: string;
  playbackUrl: string;
  chapterId?: string;
  error?: string;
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
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [coverUploading, setCoverUploading] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  // 只保留图片URL状态用于显示在封面区域，但不用于预览弹窗
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [playbackUrl, setPlaybackUrl] = useState("");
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
  


  const fetchUploadSignature = useCallback(async () => {
    try {
      console.log('开始获取上传签名');
      const response = await fetch("/api/tencent/upload-signature");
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
      return data.signature;
    } catch (error) {
      console.error('获取上传签名过程中出错:', error);
      // 重新抛出错误，让调用方知道签名获取失败
      throw error;
    }
  }, []);

  const refreshMediaInfo = useCallback(async (fileId: string) => {
    try {
      console.log(`开始获取媒体信息，fileId: ${fileId}`);
      const response = await fetch(`/api/tencent/media-info?fileId=${fileId}`);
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
      const res = await fetch("/api/cos/upload-cover", { method: "POST", body: form });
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
  }, []);

  // 处理关闭弹窗并重置状态
  const handleCloseWithReset = useCallback(() => {
    // 重置上传相关状态
    setUploadProgress(0);
    setStatusMessage("");
    setValidationError(null);
    
    // 重置表单状态
    setTitle("");
    setDescription("");
    setCoverImage("");
    setPreviewImageUrl("");
    setVideoFile(null);
    setPlaybackUrl("");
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



  // 处理视频上传和保存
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
    
    if (!videoFile) {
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
      const fileExtension = videoFile.name.split('.').pop()?.toLowerCase();
      if (!fileExtension || !ALLOWED_VIDEO_EXTENSIONS.includes(fileExtension)) {
        setValidationError("请上传以下格式的视频：WMV、RM、MOV、MPEG、MP4、3GP、FLV、AVI、RMVB、TS、ASF、MPG、WEBM、MKV、M3U8、WM、ASX、RAM、MPE、VOB、DAT、MP4V、M4V、F4V、MXF、QT、OGG");
        return;
      }
    
    try {
      setState("uploading");
      setStatusMessage("正在准备上传...");
      setUploadProgress(0);
      
      // 步骤1: 格式判断
      const isMp4 = videoFile.name.toLowerCase().endsWith('.mp4');
      console.log('视频格式判断结果:', isMp4 ? 'MP4 (直传)' : '其他格式 (需转码)');
      
      // 使用腾讯云点播SDK上传
      const TcVod = (await import("vod-js-sdk-v6")).default;
      const tcVod = new TcVod({
        getSignature: fetchUploadSignature,
      });
      
      // 步骤2: 根据格式选择上传策略
      const procedureParam = isMp4 ? undefined : 'transcodeMP4';
      
      // 生成唯一SessionContext作为回调匹配标识
      const sessionContext = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
      console.log('视频上传配置:', {
        fileName: videoFile.name,
        fileType: videoFile.type,
        isMp4,
        procedure: procedureParam,
        sessionContext
      });
      
      const uploader = tcVod.upload({
        mediaFile: videoFile,
        mediaName: title || videoFile.name,
        // 非MP4格式使用转码任务流
        procedure: procedureParam, // 转码任务流模板，输出720p MP4
        SessionContext: sessionContext, // 用于回调匹配的唯一标识（首字母大写，尝试匹配腾讯云API参数名称）
        sessionContext: sessionContext, // 用于回调匹配的唯一标识（首字母小写，兼容旧版本SDK）
      } as any);
      
      console.log('视频上传SDK调用参数:', {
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
      
      // 步骤4: 秒级返回可播放地址
      if (result.video?.url) {
        setPlaybackUrl(result.video.url);
        console.log('视频上传成功，临时播放地址:', result.video.url);
      }
      
      setState("saving");
      setStatusMessage("正在处理视频...");
      
      // 步骤5: 非MP4格式已在上传时指定了任务流，无需额外触发转码处理
      if (!isMp4) {
        console.log('非MP4格式视频，已在上传时指定了transcodeMP4任务流，等待自动转码完成');
      }
      
      // 刷新媒体信息
      const mediaInfoResult = await refreshMediaInfo(result.fileId);
      
      // 检查是否获取媒体信息时出错
      if ('error' in mediaInfoResult) {
        console.warn('获取媒体信息出错，但继续完成上传流程:', mediaInfoResult.error);
        // 这里不抛出错误，而是允许上传流程继续完成
        // 因为即使获取媒体信息失败，视频实际上已经上传成功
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
      
      // 保存章节信息到数据库
      try {
        setStatusMessage("正在保存章节信息...");
        
        // 确保有课程ID
        if (!currentCourseInfo.course_id) {
          throw new Error("缺少课程ID，无法保存章节");
        }
        
        // 构建章节数据
        const selectedCategory = chapterCategories.find(cat => cat.id === selectedChapterCategory);
        
        // 计算章节序号：如果选择了章节分类，计算该分类下的最大序号+1
        let chapterNumber = 0;
        if (selectedChapterCategory) {
          // 查找该分类下的所有章节
          const categoryChapters = chapters.filter(chapter => chapter.category_id === selectedChapterCategory);
          // 计算最大序号
          const maxNumber = categoryChapters.length > 0 
            ? Math.max(...categoryChapters.map(chapter => chapter.chapter_number)) 
            : 0;
          chapterNumber = maxNumber + 1;
        }
        
        // 确保transcoding_task_id不为空，优先使用腾讯云返回的fileId，其次使用sessionContext
        // fileId是腾讯云媒体文件的唯一标识，用于后续查询媒体信息
        const finalTranscodingTaskId = result.fileId || sessionContext || `upload_${Date.now()}_fallback`;
        
        const chapterData: any = {
          title,
          description,
          cover_image_url: finalCoverImage,
          video_url: playbackUrl || result.video?.url || '',
          class_name: currentCourseInfo.title || '未命名课程',
          chapter_group: selectedCategory?.chapters_category || '',
          category_id: selectedChapterCategory, // 添加章节ID
          chapter_number: chapterNumber, // 计算章节序号
          transcoding_task_id: finalTranscodingTaskId, // 保存腾讯云返回的fileId作为转码任务ID
          transcoding_status: !isMp4 ? 'PROCESSING' : 'FINISH' // 根据格式设置初始转码状态
        };
        
        console.log('保存章节数据:', {
          ...chapterData,
          sessionContext: finalTranscodingTaskId,
          fileId: result.fileId,
          isMp4
        });
        
        // 验证关键字段
        if (!chapterData.transcoding_task_id) {
          console.error('章节数据验证失败: transcoding_task_id不能为空');
          throw new Error('章节数据验证失败: transcoding_task_id不能为空');
        }
        
        // 调用POST接口保存章节
        const response = await fetch(`/api/courses/${currentCourseInfo.course_id}/chapters`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(chapterData)
        });
        
        const saveResult = await response.json();
        if (!response.ok) {
          throw new Error(saveResult.error || "保存章节失败");
        }
        
        setStatusMessage("视频上传成功并保存到课程!");
        
        // 调用成功回调，包含保存的章节信息
        if (onSuccess) {
          onSuccess({
            fileId: result.fileId,
            title,
            description,
            coverImage,
            playbackUrl,
            chapterId: saveResult.chapter?.id
          });
        }
      } catch (saveError) {
        console.error("保存章节信息失败:", saveError);
        setStatusMessage(`视频上传成功，但保存章节失败: ${saveError instanceof Error ? saveError.message : '未知错误'}`);
        // 即使保存失败，也调用回调，但传递错误信息
        if (onSuccess) {
          onSuccess({
            fileId: result.fileId,
            title,
            description,
            coverImage,
            playbackUrl,
            error: saveError instanceof Error ? saveError.message : '保存章节失败'
          });
        }
      }
      
      // 重置表单
      setTitle("");
      setDescription("");
      setCoverImage("");
      setVideoFile(null);
      if (videoFileInputRef.current) {
        videoFileInputRef.current.value = '';
      }
      
      // 关闭弹窗
      setTimeout(() => {
        handleCloseWithReset();
      }, 1500);
      
      setState("idle");
    } catch (error) {
      console.error("视频上传失败:", error);
      setValidationError(error instanceof Error ? error.message : "视频上传失败，请重试");
      setState("idle");
    }
  }, [title, description, coverImage, videoFile, fetchUploadSignature, refreshMediaInfo, currentCourseInfo, initialValues, onSuccess, onClose, previewImageUrl, playbackUrl, uploadCoverFile, handleCloseWithReset, chapterCategories, chapters, selectedChapterCategory]);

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
      if (event.key === 'Escape' && isOpen) {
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
              <label className="text-sm font-medium text-slate-300">视频介绍</label>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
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
                <p className="text-xs text-yellow-400">暂无章节分类，请先在课程目录页面添加章节</p>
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
                        src={coverImage || previewImageUrl} 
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
                      ) : videoFile && !coverImage ? (
                        <p className="text-sm text-yellow-400 mb-2">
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
              <label className="text-sm font-medium text-slate-300">视频文件 <span className="text-red-400">*</span></label>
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
                      
                      // 自动提取视频第一帧作为封面图片
                      extractVideoFirstFrame(file).then((imageDataUrl) => {
                        if (imageDataUrl && !coverImage) {
                          console.log('成功自动提取视频首帧作为封面图片');
                          setPreviewImageUrl(imageDataUrl);
                        } else if (!imageDataUrl) {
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
                  className="border-2 border-dashed border-slate-600 px-6 py-10 text-center bg-slate-700 hover:border-blue-400 hover:bg-slate-600 transition-all duration-300 cursor-pointer hover:shadow-md"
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
                  <p className="text-slate-300 font-medium">点击或拖拽视频文件到此处上传</p>
                  <p className="text-xs text-slate-400 mt-2">允许上传的视频格式：WMV、RM、MOV、MPEG、MP4、3GP、FLV、AVI、RMVB、TS、ASF、MPG、WEBM、MKV、M3U8、WM、ASX、RAM、MPE、VOB、DAT、MP4V、M4V、F4V、MXF、QT、OGG</p>
                  {videoFile && (
                    <p className="text-sm text-blue-400 mt-3">已选择: {videoFile.name}</p>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                将通过腾讯云点播 JS SDK 上传，后台自动调用 ApplyUpload / DescribeMediaInfos 获取地址。
              </p>
            </div>



            {uploadProgress > 0 && (
              <div className="rounded-xl bg-gradient-to-br from-blue-900/30 to-indigo-900/30 p-5 border border-blue-800 shadow-sm animate-fade-in">
                <div className="flex justify-between items-center mb-3">
                  <p className="font-medium text-white flex items-center">
                    <svg className="w-5 h-5 mr-2 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    上传进度
                  </p>
                  <p className="font-medium text-blue-400 flex items-center">
                    {uploadProgress.toFixed(0)}%
                    <svg className="w-5 h-5 ml-2 text-blue-400 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  </p>
                </div>
                <div className="w-full bg-slate-700 rounded-full h-2.5 shadow-inner overflow-hidden">
                  <div 
                    className="bg-gradient-to-r from-blue-400 to-indigo-500 h-full rounded-full transition-all duration-500 ease-in-out"
                    style={{ width: `${uploadProgress}%` }}
                  ></div>
                </div>
                <p className="mt-2 text-sm text-slate-300">
                  上传完成后会自动调用 DescribeMediaInfos 获取播放地址和封面。
                </p>
              </div>
            )}

            {validationError && (
              <div className="p-4 rounded-xl text-sm bg-red-900/50 text-red-300 border border-red-800 shadow-sm animate-fade-in">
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
                    : "上传并保存课程"}
              </button>
            </div>
          </form>
        </div>

        {/* 移除图片预览模态框 */}
      </div>
    </div>
  );
}