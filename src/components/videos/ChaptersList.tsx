'use client';

import { useState } from 'react';
import { TranscodeStatusButton } from './TranscodeStatusButton';

interface Chapter {
  id: string;
  title: string;
  description?: string | null;
  cover_image_url?: string | null;
  video_url?: string | null;
  transcoding_status?: string | null;
  transcoding_task_id?: string | null;
  chapter_number?: number | null;
  created_at?: string | null;
  chapters_category?: string | null;
  category_id?: string | null;
  course_id?: string;
}

interface ChaptersListProps {
  chapters: Chapter[];
  courseId: string;
  onEdit: (chapterId: string) => void;
  onDelete: (chapterId: string) => void;
  onStatusChange: () => void;
}

/**
 * 章节列表组件
 * 用于显示课程章节列表，并提供转码状态交互功能
 */
export function ChaptersList({
  chapters,
  courseId,
  onEdit,
  onDelete,
  onStatusChange
}: ChaptersListProps) {
  return (
    <>
      {chapters.map((chapter) => (
        <div 
          key={chapter.id} 
          className="py-3 px-6 grid grid-cols-3 md:grid-cols-8 gap-4 items-center hover:bg-slate-50 transition-all duration-200 cursor-move border-l-2 border-transparent"
        >
          {/* 章节分类选择 */}
          <div className="col-span-1">
            <div className="flex items-center space-x-1 sm:space-x-2">
              {/* 拖拽标识 */}
              <div className="text-gray-400 cursor-grab active:cursor-grabbing transition-transform duration-200 hover:scale-110">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 sm:h-5 w-4 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                </svg>
              </div>
              {/* 章节分类选择 */}
              <select 
                className="text-sm sm:text-xs border border-slate-400 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 bg-white flex-1 w-full text-black shadow-sm hover:border-blue-300 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300"
                value={chapter.chapters_category || ''}
                onChange={() => {
                  // 章节分类选择逻辑，这里简化处理
                  console.log('章节分类选择:', chapter.id, chapter.chapters_category);
                }}
              >
                <option value="" disabled>
                  请选择章节
                </option>
                {/* 章节分类选项，这里简化处理 */}
              </select>
            </div>
          </div>
          
          {/* 视频封面 */}
          <div className="hidden md:block col-span-1">
            {chapter.cover_image_url ? (
              <img 
                src={chapter.cover_image_url} 
                alt={`${chapter.title} 封面`} 
                className="w-16 h-10 object-cover rounded-md shadow-sm transition-transform duration-200 hover:scale-105"
                onError={(e) => {
                  // 图片加载失败时显示占位符
                  const target = e.target as HTMLImageElement;
                  target.style.display = 'none';
                  const placeholder = document.createElement('div');
                  placeholder.className = 'w-16 h-10 bg-slate-100 rounded-md flex items-center justify-center text-slate-400 text-xs';
                  placeholder.textContent = '暂无封面';
                  target.parentNode?.appendChild(placeholder);
                }}
              />
            ) : (
              <div className="w-16 h-10 bg-slate-100 rounded-md flex items-center justify-center text-slate-400 text-xs shadow-sm">
                暂无封面
              </div>
            )}
          </div>
          
          {/* 视频编号 */}
          <div className="hidden md:block col-span-1 text-sm font-medium text-slate-600">
            {chapter.chapter_number}
          </div>
          
          {/* 视频标题 */}
          <div className="col-span-1 text-sm font-semibold text-slate-800">
            {chapter.title}
          </div>
          
          {/* 视频简介 */}
          <div className="hidden md:block col-span-1 text-sm text-slate-500 max-w-xs truncate">
            {chapter.description}
          </div>
          
          {/* 创建时间 */}
          <div className="hidden md:block col-span-1 text-xs text-slate-500">
            {chapter.created_at ? new Date(chapter.created_at).toLocaleDateString() : ''}
          </div>
          
          {/* 转码状态按钮 */}
          <div className="hidden md:block col-span-1 text-xs">
            <TranscodeStatusButton
              chapterId={chapter.id}
              courseId={courseId}
              videoUrl={chapter.video_url}
              transcodingStatus={chapter.transcoding_status}
              transcodingTaskId={chapter.transcoding_task_id}
              onStatusChange={onStatusChange}
            />
          </div>
          
          {/* 操作按钮 */}
          <div className="col-span-1">
            <div className="flex space-x-2">
              <button
                onClick={() => onEdit(chapter.id)}
                className="text-blue-600 hover:text-blue-800 transition-all duration-200 hover:scale-110"
              >
                修改
              </button>
              <button
                onClick={() => onDelete(chapter.id)}
                className="text-red-600 hover:text-red-800 transition-all duration-200 hover:scale-110"
              >
                删除
              </button>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
