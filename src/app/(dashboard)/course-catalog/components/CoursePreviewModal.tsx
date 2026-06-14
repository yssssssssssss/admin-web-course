'use client';

import React, { useState, useRef, useEffect, useReducer } from 'react';
import Image from 'next/image';

// 定义章节数据类型
interface Chapter {
  id: string;
  name: string;
  duration: string;
  videos?: Video[];
}

// 定义视频数据类型
interface Video {
  id: string;
  name: string;
  duration: string;
  chapter_id: string;
  chapter_name?: string;
  url?: string; // 视频URL，用于真正播放视频
}

// 定义组件属性类型
interface CoursePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  courseTitle: string;
  courseDescription: string;
  courseCover: string;
  chapters: Chapter[];
}

/**
 * 课程章节预览模态框
 * 模拟手机界面展示课程章节树状图
 */
export const CoursePreviewModal: React.FC<CoursePreviewModalProps> = ({
  isOpen,
  onClose,
  courseTitle,
  courseDescription,
  courseCover,
  chapters
}) => {
  const isRemoteCourseCover = /^https?:\/\//.test(courseCover);

  // 计算总课程数量
  const totalVideos = chapters.reduce((count, chapter) => count + (chapter.videos?.length || 0), 0);

  // 整理数据为树状结构：按章节分类视频
  const treeData = chapters.map(chapter => ({
    ...chapter,
    videos: chapter.videos || []
  }));

  // 获取最后一个视频，用于上次观看标记
  const lastVideo = treeData.flatMap(chapter => chapter.videos)[treeData.flatMap(chapter => chapter.videos).length - 1];
  
  // 定义视频播放状态类型
  interface VideoState {
    currentVideoId: string | null;
    isPlaying: boolean;
    currentVideoUrl: string | null;
  }
  
  // 定义action类型
  type VideoAction = 
    | { type: 'SET_VIDEO'; payload: { id: string; url: string | null } }
    | { type: 'SET_PLAYING'; payload: boolean }
    | { type: 'RESET_VIDEO' };
  
  // 初始状态
  const initialVideoState: VideoState = {
    currentVideoId: null,
    isPlaying: false,
    currentVideoUrl: null
  };
  
  // Reducer函数
  const videoReducer = (state: VideoState, action: VideoAction): VideoState => {
    switch (action.type) {
      case 'SET_VIDEO':
        return {
          ...state,
          currentVideoId: action.payload.id,
          currentVideoUrl: action.payload.url,
          isPlaying: false // 切换视频时重置播放状态
        };
      case 'SET_PLAYING':
        return {
          ...state,
          isPlaying: action.payload
        };
      case 'RESET_VIDEO':
        return initialVideoState;
      default:
        return state;
    }
  };
  
  // 状态管理 - 初始化时设置为null，确保未选择视频时显示课程封面
  const [activeTab, setActiveTab] = useState<'directory' | 'details'>('directory');
  const [videoState, dispatch] = useReducer(videoReducer, initialVideoState);
  // 章节展开状态 - 存储每个章节的展开状态
  const [expandedChapters, setExpandedChapters] = useState<{ [key: string]: boolean }>({});
  const [progress, setProgress] = useState(0);
  
  // 解构状态
  const { currentVideoId, isPlaying, currentVideoUrl } = videoState;
  
  // 视频元素引用
  const videoRef = useRef<HTMLVideoElement>(null);
  
  // 当前视频对象
  const currentVideo = currentVideoId ? treeData.flatMap(chapter => chapter.videos).find(video => video.id === currentVideoId) : null;

  // 监听视频URL变化，自动播放视频
  useEffect(() => {
    if (videoRef.current && currentVideoUrl) {
      // 视频加载完成后自动播放
      const playVideo = async () => {
        try {
          await videoRef.current!.play();
        } catch (error) {
          console.error('视频播放失败:', error);
          dispatch({ type: 'SET_PLAYING', payload: false });
        }
      };
      playVideo();
    }
  }, [currentVideoUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const updateProgress = () => {
      if (!video.duration || Number.isNaN(video.duration)) {
        setProgress(0);
        return;
      }
      setProgress((video.currentTime / video.duration) * 100);
    };

    updateProgress();
    video.addEventListener('timeupdate', updateProgress);
    video.addEventListener('loadedmetadata', updateProgress);
    video.addEventListener('durationchange', updateProgress);
    video.addEventListener('ended', updateProgress);

    return () => {
      video.removeEventListener('timeupdate', updateProgress);
      video.removeEventListener('loadedmetadata', updateProgress);
      video.removeEventListener('durationchange', updateProgress);
      video.removeEventListener('ended', updateProgress);
    };
  }, [currentVideoUrl]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      {/* 手机模拟器 */}
      <div className="relative h-[800px] w-[375px] overflow-hidden rounded-[3rem] border-[8px] border-gray-800 bg-white shadow-2xl">
        {/* 状态栏 */}
        <div className="flex h-12 items-end justify-between px-6 pb-2 text-xs font-medium text-black">
          <span>9:41</span>
          <div className="flex gap-1">
            <div className="h-2.5 w-2.5 rounded-full bg-black"></div>
            <div className="h-2.5 w-2.5 rounded-full bg-black"></div>
            <div className="h-2.5 w-2.5 rounded-full bg-black"></div>
          </div>
        </div>

        {/* 头部导航 */}
        <div className="flex items-center justify-between px-4 py-2 bg-gray-50">
          <button 
            onClick={onClose}
            className="text-black"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <span className="font-medium text-black">课程详情</span>
          <div className="w-6"></div>
        </div>

        {/* 主内容区 */}
        <div className="h-[calc(100%-88px)] overflow-y-auto bg-gray-50 pb-8">
          {/* 视频播放器 */}
          <div className="aspect-video w-full bg-black relative">
            {/* 专栏封面 - 仅在未选择视频时显示 */}
            {!currentVideoId ? (
              <div className="absolute inset-0">
                <Image 
                  src={courseCover} 
                  alt={courseTitle} 
                  fill 
                  className="object-cover opacity-100"
                  unoptimized={isRemoteCourseCover}
                />
              </div>
            ) : (
              // 视频相关内容 - 仅在选择视频后显示，且永久隐藏专栏封面
              <>
                {/* 视频元素 - 始终渲染，通过src属性控制播放内容 */}
                <video 
                  ref={videoRef}
                  className="w-full h-full object-contain"
                  src={currentVideoUrl || ''}
                  onPlay={() => dispatch({ type: 'SET_PLAYING', payload: true })}
                  onPause={() => dispatch({ type: 'SET_PLAYING', payload: false })}
                  onEnded={() => dispatch({ type: 'SET_PLAYING', payload: false })}
                  onError={(e) => {
                    console.error('视频加载错误:', e);
                    dispatch({ type: 'SET_PLAYING', payload: false });
                  }}
                />
                
                {/* 视频封面 - 仅在视频未播放时显示，不再显示专栏封面 */}
                {!isPlaying && currentVideoUrl && (
                  <div className="absolute inset-0">
                    {/* 使用视频封面或默认图片，不再使用专栏封面 */}
                    <div className="absolute inset-0 flex items-center justify-center bg-black">
                      <span className="text-white/50">{currentVideo?.name || ''}</span>
                    </div>
                  </div>
                )}
                
                {/* 进度条 - 仅在选择视频后显示 */}
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                  <div 
                    className="h-full bg-blue-500" 
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
                
                {/* 视频标题 - 仅在选择视频后显示，播放时隐藏 */}
                {currentVideo && (
                  <div className={`absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent transition-opacity duration-300 ${isPlaying ? 'opacity-0' : 'opacity-100'}`}>
                    <h3 className="text-white font-medium">{currentVideo.name}</h3>
                  </div>
                )}
              </>
            )}
            
            {/* 播放/暂停按钮 - 智能显示逻辑 */}
            <div 
              className={`absolute inset-0 flex items-center justify-center cursor-pointer transition-opacity duration-300 ${isPlaying ? 'opacity-0' : 'opacity-100'}`}
              onClick={() => {
                if (videoRef.current && videoRef.current.currentSrc) {
                  // 直接更新状态，确保UI立即反映最新状态
                  const newIsPlaying = !isPlaying;
                  dispatch({ type: 'SET_PLAYING', payload: newIsPlaying });
                  
                  // 然后控制视频播放状态
                  if (newIsPlaying) {
                    videoRef.current.play().catch(error => {
                      console.error('播放失败:', error);
                      dispatch({ type: 'SET_PLAYING', payload: false });
                    });
                  } else {
                    videoRef.current.pause();
                  }
                }
              }}
            >
              <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur flex items-center justify-center hover:bg-white/30 transition-colors">
                {isPlaying ? (
                  <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center">
                    <div className="w-2 h-8 bg-gray-900 mx-auto"></div>
                  </div>
                ) : (
                  <div className="w-0 h-0 border-l-[12px] border-l-white border-y-[8px] border-y-transparent ml-1"></div>
                )}
              </div>
            </div>
          </div>

          {/* 课程信息 */}
          <div className="bg-white p-4 mb-2">
            <h1 className="text-lg font-bold text-gray-900 mb-1">{courseTitle}</h1>
            <p className="text-xs text-gray-500">{totalVideos} 节课 · {courseDescription}</p>
          </div>

          {/* 标签切换 */}
          <div className="flex border-b border-gray-100 bg-white sticky top-0 z-10">
            <button 
              className={`flex-1 py-3 text-center text-sm font-medium transition-colors ${activeTab === 'directory' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500'}`}
              onClick={() => setActiveTab('directory')}
            >
              目录
            </button>
            <button 
              className={`flex-1 py-3 text-center text-sm font-medium transition-colors ${activeTab === 'details' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500'}`}
              onClick={() => setActiveTab('details')}
            >
              详情
            </button>
          </div>

          {/* 内容区域 */}
          <div>
            {/* 目录内容 */}
            {activeTab === 'directory' && (
              <div className="bg-white">
                {/* 章节和视频列表 */}
                {treeData.map((chapter, chapterIndex) => (
                  <div key={chapter.id} className="border-b border-gray-50">
                    {/* 章节标题 - 可点击展开/收缩 */}
                    <div 
                      className="py-3 px-4 flex items-center justify-between cursor-pointer hover:bg-gray-50 transition-colors"
                      onClick={() => {
                        // 切换章节展开状态
                        setExpandedChapters(prev => ({
                          ...prev,
                          [chapter.id]: !prev[chapter.id]
                        }));
                      }}
                    >
                      <div className="flex items-center">
                        <svg 
                            className={`w-4 h-4 mr-2 transition-transform duration-200 text-gray-900 ${expandedChapters[chapter.id] ? 'transform rotate-90' : ''}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        <h3 className="text-base font-bold text-gray-900">{chapter.name}</h3>
                      </div>
                      <div className="text-xs text-gray-400">
                        {chapter.videos.length} 个视频
                      </div>
                    </div>
                    
                    {/* 视频列表 - 根据展开状态显示/隐藏 */}
                    {expandedChapters[chapter.id] && (
                      <div className="px-10">
                        {chapter.videos.map((video, videoIndex) => (
                          <div 
                            key={video.id} 
                            className={`py-3 border-b border-gray-50 flex items-start gap-3 cursor-pointer transition-all hover:bg-gray-50 ${currentVideoId === video.id ? 'bg-blue-50/50 -mx-4 px-4' : ''}`}
                            onClick={(e) => {
                              // 阻止事件冒泡，防止触发章节展开/收缩
                              e.stopPropagation();
                              // 切换到点击的视频
                              dispatch({ type: 'SET_VIDEO', payload: { id: video.id, url: video.url || null } });
                            }}
                          >
                            {/* 序号 - 隐藏 */}
                            <div className="hidden"></div>
                            
                            {/* 视频信息 */}
                            <div className="flex-1">
                              <h3 className={`text-sm font-medium mb-1 ${currentVideoId === video.id ? 'text-blue-600' : 'text-gray-900'}`}>
                                {video.name}
                              </h3>
                            </div>
                            
                            {/* 播放按钮 */}
                            <div className="mt-1">
                              <div className={`w-6 h-6 flex items-center justify-center rounded-full transition-colors ${currentVideoId === video.id && isPlaying ? 'text-blue-600 bg-blue-100' : 'text-gray-300 hover:text-blue-500'}`}>
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  {currentVideoId === video.id && isPlaying ? (
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 4h4m6 0h4M6 4l6 6m6-6l-6 6m-6 6h4m6 0h4m-6 0l6-6m6 6l-6-6" />
                                  ) : (
                                    <polygon points="10 8 16 12 10 16 10 8"></polygon>
                                  )}
                                </svg>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 详情内容 */}
            {activeTab === 'details' && (
              <div className="bg-white px-4 py-6 text-sm text-gray-600 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-gray-900 mb-2">课程介绍</h3>
                  <p className="line-height-relaxed leading-6">
                    {courseDescription || '暂无课程介绍'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Home Indicator */}
        <div className="absolute bottom-1 left-1/2 h-1 w-32 -translate-x-1/2 rounded-full bg-black"></div>
        
        {/* 外部关闭按钮 */}
        <button 
          onClick={onClose}
          className="absolute -right-16 top-0 p-2 text-white/50 hover:text-white transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
