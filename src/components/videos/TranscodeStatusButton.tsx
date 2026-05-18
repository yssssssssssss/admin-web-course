'use client';

import { useState } from 'react';
import { isLikelySourceVodUrl, isTranscodedVodUrl } from '@/lib/tencent-video-url';

interface TranscodeStatusButtonProps {
  chapterId: string;
  courseId: string;
  videoUrl?: string | null;
  transcodingStatus?: string | null;
  transcodingTaskId?: string | null;
  onStatusChange?: () => void;
}

/**
 * 转码状态按钮组件
 * 用于显示视频转码状态，并提供刷新和触发转码功能
 */
export function TranscodeStatusButton({
  chapterId,
  courseId,
  videoUrl,
  transcodingStatus,
  transcodingTaskId,
  onStatusChange
}: TranscodeStatusButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const normalizedStatus = String(transcodingStatus || '').toUpperCase();
  const isSourceVodUrl = isLikelySourceVodUrl(videoUrl);
  const isFinished = isTranscodedVodUrl(videoUrl) || (normalizedStatus === 'FINISH' && !isSourceVodUrl);
  
  // 格式化状态显示文本
  const getStatusText = () => {
    if (isFinished) return '已转码';
    if (isSourceVodUrl && transcodingTaskId) return '待同步';
    if (normalizedStatus === 'PROCESSING') return '转码中';
    return '未转码';
  };
  
  // 获取状态样式
  const getStatusClass = () => {
    if (isFinished) return 'bg-green-100 text-green-800';
    if (isSourceVodUrl && transcodingTaskId) return 'bg-orange-100 text-orange-800 hover:bg-orange-200 cursor-pointer';
    if (normalizedStatus === 'PROCESSING') return 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200 cursor-pointer';
    return 'bg-slate-100 text-slate-800 hover:bg-slate-200 cursor-pointer';
  };
  
  // 获取按钮提示文本
  const getTitleText = () => {
    if (isFinished) return ''; // 已转码状态无需提示
    if (isSourceVodUrl && transcodingTaskId) return '点击同步转码后的视频地址';
    if (normalizedStatus === 'PROCESSING') return '点击刷新转码状态';
    return '点击开始转码';
  };
  
  // 处理按钮点击事件
  const handleClick = async () => {
    if (isFinished) return;
    
    setIsLoading(true);
    
    try {
      if ((normalizedStatus === 'PROCESSING' || isSourceVodUrl) && transcodingTaskId) {
        // 刷新转码状态
        const response = await fetch(`/api/tencent/query-transcoding-status?taskId=${transcodingTaskId}`);
        const data = await response.json();
        if (data.success) {
          // 刷新章节列表
          onStatusChange?.();
          alert('转码状态已刷新');
        } else {
          alert('刷新转码状态失败：' + data.error);
        }
      } else {
        // 新建转码任务，使用原视频地址进行转码
        if (!confirm('确定要开始转码吗？')) {
          return;
        }
        
        // 调用API创建转码任务
        const response = await fetch(`/api/courses/${courseId}/chapters/${chapterId}/transcode`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            procedureName: 'transcodeMP4'
          }),
        });
        
        const data = await response.json();
        if (data.success) {
          // 刷新章节列表
          onStatusChange?.();
          alert('已开始转码');
        } else {
          alert('创建转码任务失败：' + data.error);
        }
      }
    } catch (error) {
      console.error('操作失败:', error);
      alert('操作失败，请稍后重试');
    } finally {
      setIsLoading(false);
    }
  };
  
  // 已转码状态显示静态标签
  if (isFinished) {
    return (
      <span className="px-3 py-1 rounded-full font-medium bg-green-100 text-green-800">
        已转码
      </span>
    );
  }
  
  // 转码中或未转码状态显示可点击按钮
  return (
    <button
      onClick={handleClick}
      disabled={isLoading}
      className={`px-3 py-1 rounded-full font-medium transition-all duration-200 flex items-center justify-center hover:shadow-md ${getStatusClass()} ${isLoading ? 'opacity-70 cursor-not-allowed' : ''}`}
      title={getTitleText()}
    >
      {isLoading ? '处理中...' : getStatusText()}
    </button>
  );
}
