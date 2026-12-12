"use client";

import Image from 'next/image';
import React, { useState, useRef } from 'react';
// 临时定义 FullChapter 类型，避免模块缺失报错
interface FullChapter {
  id: string;
  title: string;
  chapter_group?: string;
  chapter_number: number;
  description?: string;
  cover_image_url?: string;
  video_url?: string;
}

const updateChapter = async (id: string, data: Partial<FullChapter>): Promise<FullChapter> => {
  const res = await fetch(`/api/course-chapters/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || '更新失败');
  }
  return json.chapter as FullChapter;
};

interface ChapterEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapter: FullChapter | null;
  onUpdate: (updatedChapter: FullChapter) => void;
  onToast: (message: string) => void;
}

const ChapterEditModal: React.FC<ChapterEditModalProps> = ({
  isOpen,
  onClose,
  chapter,
  onUpdate,
  onToast
}) => {
  // 直接使用chapter初始化selectedChapter，避免状态同步问题
  const uploadIdRef = useRef('');
  const [selectedChapter, setSelectedChapter] = useState<FullChapter>(chapter || {
    id: '',
    title: '',
    chapter_number: 1
  });
  const [newCoverImageUrl, setNewCoverImageUrl] = useState<string | null>(null);
  const [newVideoUrl, setNewVideoUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState<boolean>(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  
  // 当传入的chapter变化时，更新内部状态
  React.useEffect(() => {
    if (chapter) {
      setSelectedChapter(chapter);
      // 重置上传状态
      setNewCoverImageUrl(null);
      setNewVideoUrl(null);
      setCoverUrl(null);
    }
  }, [chapter]);

  // 条件渲染：确保只有在isOpen、chapter都有效的情况下才渲染弹窗内容
  if (!isOpen || !chapter) {
    return null;
  }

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

  // 封面图上传函数
  const handleCoverUpload = async (file: File) => {
    setCoverUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/cos/upload-cover?chapterId=${encodeURIComponent(chapter?.id || '')}`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "封面上传失败");
      }
      const coverImageUrl = String(data.coverUrl || "");
      setCoverUrl(coverImageUrl);
      setNewCoverImageUrl(coverImageUrl);
      
      console.log('封面图上传成功，URL:', coverImageUrl);
    } catch (error) {
      console.error('封面图上传失败:', error);
      alert('封面图上传失败，请重试');
    } finally {
      setCoverUploading(false);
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
  const handleVideoUpload = async (file: File) => {
    // 验证视频文件格式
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
    
    setUploading(true);
    setUploadProgress(0);
    try {
      console.log('开始上传视频文件:', file.name);
      
      // 步骤1: 格式判断
      const isMp4 = file.name.toLowerCase().endsWith('.mp4');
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
      console.log('章节编辑视频上传配置:', {
        fileName: file.name,
        fileType: file.type,
        isMp4,
        procedure: procedureParam,
        sessionContext
      });
      
      const uploadOptions = {
        mediaFile: file,
        mediaName: file.name,
        // 所有格式使用转码任务流
        procedure: procedureParam, // 转码任务流模板，输出720p MP4
        SessionContext: sessionContext, // 用于回调匹配的唯一标识（首字母大写，尝试匹配腾讯云API参数名称）
        sessionContext: sessionContext, // 用于回调匹配的唯一标识（首字母小写，兼容旧版本SDK）
      };
      const uploader = tcVod.upload(uploadOptions);
      
      console.log('章节编辑视频上传SDK调用参数:', {
        mediaFile: file.name,
        mediaName: file.name,
        procedure: procedureParam,
        SessionContext: sessionContext,
        sessionContext: sessionContext
      });
      
      // 监听上传进度
      uploader.on("media_progress", (info: { percent: number }) => {
        setUploadProgress(Math.round((info.percent || 0) * 100));
      });
      
      // 步骤3: 等待上传完成，获取临时播放地址
      const result = await uploader.done();
      
      // 步骤4: 秒级返回可播放地址
      if (result.video?.url) {
        // 先设置为临时URL，用于立即显示
        setNewVideoUrl(result.video.url);
        console.log('视频上传成功，临时播放地址:', result.video.url);
        
          // 步骤6: 已在上传时指定任务流，无需额外触发转码处理
          console.log('视频已指定transcodeMP4任务流，等待自动转码完成');
        
        // 步骤7: 刷新媒体信息，获取正式云点播URL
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
              
              // 步骤5: 使用正式URL更新数据库状态
              if (selectedChapter.id) {
                try {
                  const transcodingStatus = 'PROCESSING';
                  // 确保transcoding_task_id不为空
                  const finalTranscodingTaskId = result.fileId || sessionContext || `chapter_edit_${Date.now()}_fallback`;
                  
                  const updateData = {
                    video_url: formalUrl, // 使用正式URL更新数据库
                    transcoding_status: transcodingStatus,
                    transcoding_task_id: finalTranscodingTaskId, // 使用SessionContext或FileId作为回调匹配标识，确保不为空
                    transcoding_error: null
                  };
                  
                  console.log('章节编辑更新数据库状态:', {
                    chapterId: selectedChapter.id,
                    ...updateData,
                    originalSessionContext: sessionContext,
                    fileId: result.fileId
                  });
                  
                  await fetch(`/api/course-chapters/${selectedChapter.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({...updateData, uploadId: uploadIdRef.current})
                  });
                  console.log('章节编辑数据库状态更新成功，转码状态:', transcodingStatus);
                } catch (error) {
                  console.error('章节编辑更新数据库状态失败:', error);
                }
              }
            } else {
              console.warn('未获取到正式云点播URL，playInfo.Url为空');
              // 如果未能获取到正式URL，则使用临时URL更新数据库
              if (selectedChapter.id) {
                try {
                  const transcodingStatus = 'PROCESSING';
                  // 确保transcoding_task_id不为空
                  const finalTranscodingTaskId = result.fileId || sessionContext || `chapter_edit_${Date.now()}_fallback`;
                  
                  const updateData = {
                    video_url: result.video.url,
                    transcoding_status: transcodingStatus,
                    transcoding_task_id: finalTranscodingTaskId,
                    transcoding_error: null
                  };
                  
                  await fetch(`/api/course-chapters/${selectedChapter.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({...updateData, uploadId: uploadIdRef.current})
                  });
                } catch (error) {
                  console.error('章节编辑更新数据库状态失败:', error);
                }
              }
            }
          } else {
            console.warn('未获取到正式云点播URL，PlayInfoSet不存在或为空');
            // 如果未能获取到正式URL，则使用临时URL更新数据库
            if (selectedChapter.id) {
              try {
                const transcodingStatus = 'PROCESSING';
                // 确保transcoding_task_id不为空
                const finalTranscodingTaskId = result.fileId || sessionContext || `chapter_edit_${Date.now()}_fallback`;
                
                const updateData = {
                  video_url: result.video.url,
                  transcoding_status: transcodingStatus,
                  transcoding_task_id: finalTranscodingTaskId,
                  transcoding_error: null
                };
                
                await fetch(`/api/course-chapters/${selectedChapter.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({...updateData, uploadId: uploadIdRef.current})
                });
              } catch (error) {
                console.error('章节编辑更新数据库状态失败:', error);
              }
            }
          }
        } else {
          console.warn('未获取到正式云点播URL，MediaInfoSet不存在或为空');
          // 如果未能获取到正式URL，则使用临时URL更新数据库
          if (selectedChapter.id) {
            try {
              const transcodingStatus = 'PROCESSING';
              // 确保transcoding_task_id不为空
              const finalTranscodingTaskId = result.fileId || sessionContext || `chapter_edit_${Date.now()}_fallback`;
              
              const updateData = {
                video_url: result.video.url,
                transcoding_status: transcodingStatus,
                transcoding_task_id: finalTranscodingTaskId,
                transcoding_error: null
              };
              
              await fetch(`/api/course-chapters/${selectedChapter.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({...updateData, uploadId: uploadIdRef.current})
              });
            } catch (error) {
              console.error('章节编辑更新数据库状态失败:', error);
            }
          }
        }
      }
      
    } catch (error) {
      console.error('视频上传失败:', error);
      alert('视频上传失败，请重试');
      
      // 上传失败时更新数据库状态
      if (selectedChapter.id) {
        try {
          await fetch(`/api/course-chapters/${selectedChapter.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transcoding_status: 'FAILED',
              transcoding_error: error instanceof Error ? error.message : '上传失败'
            })
          });
        } catch (dbError) {
          console.error('更新数据库失败状态失败:', dbError);
        }
      }
    } finally {
      setUploading(false);
      // 重置input，允许重新选择同一文件
      if (videoFileInputRef.current) {
        videoFileInputRef.current.value = '';
      }
    }
  };

  // 处理保存
  const handleSave = async () => {
     
    // 准备更新数据，只包含有变化的字段
    const updateData: Partial<FullChapter> = {};
     
    // 检查是否有任何更改需要提交
    let hasChanges = false;

    // 更新基本字段
    if (selectedChapter.title !== chapter?.title) {
      updateData.title = selectedChapter.title;
      hasChanges = true;
    }
    
    if (selectedChapter.chapter_group !== chapter?.chapter_group) {
      updateData.chapter_group = selectedChapter.chapter_group;
      hasChanges = true;
    }
    
    if (selectedChapter.chapter_number !== chapter?.chapter_number) {
      updateData.chapter_number = selectedChapter.chapter_number;
      hasChanges = true;
    }
    
    if (selectedChapter.description !== chapter?.description) {
      updateData.description = selectedChapter.description;
      hasChanges = true;
    }

    // 如果有新的封面图URL，则添加到更新数据中
    if (newCoverImageUrl && newCoverImageUrl !== selectedChapter.cover_image_url) {
      updateData.cover_image_url = newCoverImageUrl;
      hasChanges = true;
    }
     
    // 如果有新的视频URL，则添加到更新数据中
    if (newVideoUrl && newVideoUrl !== selectedChapter.video_url) {
      updateData.video_url = newVideoUrl;
      hasChanges = true;
    }
    
    // 如果没有任何更改，则直接关闭模态框
    if (!hasChanges) {
      onClose();
      return;
    }
     
    try {
      // 调用更新API
      const updatedChapter = await updateChapter(selectedChapter.id, updateData);
       
      // 更新父组件状态
      onUpdate(updatedChapter);
      
      // 重置上传状态
      setNewCoverImageUrl(null);
      setNewVideoUrl(null);
      setCoverUrl(null);
      
      // 关闭模态框并显示成功提示
      onClose();
      onToast('保存成功');
    } catch (error) {
      console.error('保存失败:', error);
      // 显示错误提示
      alert(error instanceof Error ? error.message : '保存失败，请重试');
    }
  };

  // 处理取消
  const handleCancel = () => {
    // 重置上传状态
    setNewCoverImageUrl(null);
    setNewVideoUrl(null);
    setCoverUrl(null);
    onClose();
  };
  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto relative">
        <button 
          onClick={handleCancel}
          className="absolute top-4 right-4 bg-white rounded-full p-1 shadow-lg text-gray-700 z-10"
        >
          ✕
        </button>
        <form className="rounded-xl bg-white p-6 shadow-lg transition-all duration-300 card-hover">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-slate-900">编辑视频信息</h2>
            {/* <p className="text-sm text-slate-500 mt-1">修改章节课程信息，将同步到 Supabase 的 course_chapters 表。</p> */}
          </div>
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">章节课程标题 <span className="text-red-500">*</span></label>
                <input 
                  className="w-full rounded-lg border border-slate-400 px-4 py-2.5 text-slate-700 focus:border-blue-400 focus:ring-2 focus:ring-blue-200 focus:outline-none transition-all duration-300 hover:border-slate-500" 
                  placeholder="第1课：AI 产品设计基础" 
                  value={selectedChapter.title || ''} 
                  onChange={(e) => setSelectedChapter({...selectedChapter, title: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">封面图</label>
                <div className="flex gap-4 w-full">
                  {/* 左侧：原有封面 */}
                  <div className="flex-1 rounded-lg border border-slate-400 overflow-hidden">
                    <div className="p-3 bg-slate-50 border-b border-slate-300">
                      <p className="text-sm text-slate-700 font-medium">原有封面</p>
                    </div>
                    <div className="aspect-video bg-slate-50 flex items-center justify-center p-4">
                      {selectedChapter.cover_image_url ? (
                        <Image
                          unoptimized
                          width={640}
                          height={360}
                          src={selectedChapter.cover_image_url} 
                          alt="章节封面" 
                          className="w-full h-full object-cover rounded"
                        />
                      ) : (
                        <p className="text-slate-400 text-sm">暂无封面</p>
                      )}
                    </div>
                  </div>
                     
                  {/* 右侧：新封面 */}
                  <div className="flex-1 rounded-lg border border-slate-300 overflow-hidden">
                    <div className="p-3 bg-slate-50 border-b border-slate-200">
                      <p className="text-sm text-slate-700 font-medium">新封面预览</p>
                    </div>
                    <div className="aspect-video flex flex-col items-center justify-center bg-slate-50 p-4">
                      {coverUrl ? (
                        <Image
                          unoptimized
                          width={640}
                          height={360}
                          src={coverUrl}
                          alt="新章节封面预览"
                          className="w-full h-full object-cover rounded"
                        />
                      ) : (
                        <div className="text-center">
                          <input 
                            ref={coverFileInputRef}
                            type="file" 
                            accept="image/*" 
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                handleCoverUpload(file);
                                // 重置input，以便可以重复选择同一个文件
                                e.target.value = '';
                              }
                            }}
                          />
                          <p 
                            className="text-slate-400 text-sm mb-4 cursor-pointer hover:text-blue-500 transition-colors duration-200 active:scale-95"
                            onClick={() => coverFileInputRef.current?.click()}
                          >
                            {coverUploading ? '上传中...' : '未上传新封面，点击选择图片'}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">章节主体名称</label>
                <input 
                  className="w-full rounded-lg border border-slate-400 px-4 py-2.5 text-slate-700 focus:border-blue-400 focus:ring-1 focus:ring-blue-400 focus:outline-none transition-all" 
                  placeholder="如：课程简介" 
                  value={selectedChapter.chapter_group || ''} 
                  onChange={(e) => setSelectedChapter({...selectedChapter, chapter_group: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">主章节编号.章节课程编号 <span className="text-red-500">*</span></label>
                <input 
                  type="text" 
                  className="w-full rounded-lg border border-slate-400 px-4 py-2.5 text-slate-700 focus:border-blue-400 focus:ring-1 focus:ring-blue-400 focus:outline-none transition-all" 
                  placeholder="如：1、1.1、1.2、2、2.1" 
                  value={selectedChapter.chapter_number?.toString() || '1'} 
                  onChange={(e) => {
                    // 只允许数字和小数点
                    let value = e.target.value;
                    // 移除非数字和小数点字符
                    value = value.replace(/[^0-9.]/g, '');
                    // 确保只有一个小数点
                    const parts = value.split('.');
                    if (parts.length > 2) {
                      value = parts[0] + '.' + parts.slice(1).join('');
                    }
                    // 限制小数点后最多两位
                    if (parts.length === 2 && parts[1].length > 2) {
                      value = parts[0] + '.' + parts[1].substring(0, 2);
                    }
                    setSelectedChapter({...selectedChapter, chapter_number: parseFloat(value) || 0});
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">章节课程描述</label>
              <textarea 
                className="w-full rounded-lg border border-slate-400 px-4 py-2.5 text-slate-700 focus:border-blue-400 focus:ring-1 focus:ring-blue-400 focus:outline-none transition-all min-h-[100px] resize-y"
                placeholder="请输入章节课程描述"
                value={selectedChapter.description || ''}
                onChange={(e) => setSelectedChapter({...selectedChapter, description: e.target.value})}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">视频文件</label>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* 左侧：原有视频 */}
                <div className="rounded-lg border border-slate-400 overflow-hidden">
                  <div className="p-3 bg-slate-50 border-b border-slate-200">
                    <p className="text-sm text-slate-700 font-medium">原有视频</p>
                  </div>
                  {selectedChapter.video_url ? (
                    <div className="p-4">
                      <video 
                        src={selectedChapter.video_url} 
                        controls 
                        className="w-full aspect-video object-contain bg-black rounded"
                        poster={selectedChapter.cover_image_url || ''}
                      />
                      <p className="text-xs text-slate-500 mt-2 break-all">
                        {selectedChapter.video_url}
                      </p>
                    </div>
                  ) : (
                    <div className="aspect-video bg-slate-50 flex items-center justify-center p-4">
                      <p className="text-slate-400 text-sm">暂无视频</p>
                    </div>
                  )}
                </div>

                {/* 右侧：新视频 */}
                <div className="rounded-lg border border-slate-300 overflow-hidden">
                  <div className="p-3 bg-slate-50 border-b border-slate-200">
                    <p className="text-sm text-slate-700 font-medium">新视频预览</p>
                  </div>
                  {newVideoUrl ? (
                    <div className="p-4">
                      <video 
                        src={newVideoUrl} 
                        controls 
                        className="w-full aspect-video object-contain bg-black rounded"
                        poster={coverUrl || selectedChapter.cover_image_url || ''}
                      />
                      <p className="text-xs text-slate-500 mt-2 break-all">
                        {newVideoUrl}
                      </p>
                    </div>
                  ) : (
                    <div className="aspect-video flex flex-col items-center justify-center bg-slate-50 p-4">
                      <input 
                        ref={videoFileInputRef}
                        type="file" 
                        accept="video/*,.wmv,.rm,.mov,.mpeg,.mp4,.3gp,.flv,.avi,.rmvb,.ts,.asf,.mpg,.webm,.mkv,.m3u8,.wm,.asx,.ram,.mpe,.vob,.dat,.mp4v,.m4v,.f4v,.mxf,.qt,.ogg" 
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleVideoUpload(file);
                          }
                        }}
                      />
                      {uploading ? (
                        <div className="text-center">
                          <p className="text-slate-400 text-sm mb-2">上传中...</p>
                          <div className="w-full bg-gray-200 rounded-full h-2.5">
                            <div 
                              className="bg-blue-600 h-2.5 rounded-full transition-all duration-300 ease-in-out"
                              style={{ width: `${uploadProgress}%` }}
                            ></div>
                          </div>
                          <p className="text-xs text-slate-500 mt-2">{uploadProgress}%</p>
                        </div>
                      ) : (
                        <p 
                          className="text-slate-400 text-sm cursor-pointer hover:text-blue-500 transition-colors duration-200 active:scale-95"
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

            <div className="flex justify-end gap-3">
              <button 
                type="button" 
                onClick={handleCancel}
                className="rounded-lg border border-slate-400 px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50 focus:bg-slate-50 transition-all duration-300 card-hover"
              >
                取消
              </button>
              <button 
                type="button" 
                className="rounded-lg bg-gradient-to-r from-blue-600 to-blue-400 py-2.5 font-medium text-white hover:from-blue-500 hover:to-blue-300 focus:bg-blue-500 transition-all duration-300 shadow-md hover:shadow-lg card-hover"
                onClick={handleSave}
              >
                保存修改
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ChapterEditModal;
