import React, { useEffect, useState } from 'react';

// 定义用户数据类型
interface User {
  user_id: string;
  version: string;
  user_name: string;
  phone?: string;
  avatar_url?: string;
}

// 定义课程数据类型
interface Course {
  course_id: string;
  title: string;
  description?: string;
  cover_image?: string | null;
}

// 定义组件属性类型
interface CourseAuthorizationModalProps {
  saving: boolean;
  onClose: () => void;
  onSubmit: (authorizationData: { courses: string[]; expected: Record<string, string | null>; start_date: string; end_date: string | null }) => void;
  user: User; // 真实用户数据
  courses: Course[]; // 真实课程数据
  selectedCourseId: string;
}

/**
 * 课程授权配置模态框组件
 * 为客户用户配置课程授权，包括选择课程和设置授权时间范围
 */
export const CourseAuthorizationModal: React.FC<CourseAuthorizationModalProps> = ({ 
  saving,
  onClose, 
  onSubmit,
  user,
  courses,
  selectedCourseId
}) => {
  // 状态管理
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ start_date?: string; end_date?: string }>({});

  const [selected, setSelected] = useState([selectedCourseId]);
  const [versions, setVersions] = useState<Record<string, string>>();
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/courses/${selectedCourseId}/users/${user.user_id}/authorizations`, {
      cache: 'no-store', signal: controller.signal,
    }).then(async res => {
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || '授权读取失败');
      if (body.versions?.[selectedCourseId] !== user.version) throw new Error('当前授权已变化，请刷新后重试');
      if (!controller.signal.aborted) setVersions(body.versions);
    }).catch(e => {
      if (!controller.signal.aborted) setLoadError(e instanceof Error ? e.message : '授权读取失败');
    });
    return () => controller.abort();
  }, [selectedCourseId, user.user_id, user.version]);

  // 使用传入的真实用户数据
  const currentUser = user;

  // 找到当前选中的课程
  const currentCourse = courses.find(course => course.course_id === selectedCourseId);

  // 处理开始日期变化
  const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value || null;
    setStartDate(value);
    
    // 重置错误
    setErrors(prev => ({ ...prev, start_date: undefined }));
    
    // 设置默认开始日期为当前时间
    const currentDate = new Date().toISOString().split('T')[0];
    const finalStartDate = value || currentDate;
    
    // 如果结束日期早于开始日期，自动清空结束日期
    if (endDate && endDate < finalStartDate) {
      setEndDate(null);
      setErrors(prev => ({ ...prev, end_date: '结束日期不能早于开始日期' }));
    }
  };

  // 处理结束日期变化
  const handleEndDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value || null;
    setEndDate(value);
    
    // 重置错误
    setErrors(prev => ({ ...prev, end_date: undefined }));
    
    // 设置默认开始日期为当前时间
    const currentDate = new Date().toISOString().split('T')[0];
    const finalStartDate = startDate || currentDate;
    
    // 验证结束日期不能早于开始日期
    if (value && value < finalStartDate) {
      setErrors(prev => ({ ...prev, end_date: '结束日期不能早于开始日期' }));
    }
  };

  // 处理表单提交
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    // 验证逻辑
    const newErrors: { start_date?: string; end_date?: string } = {};
    
    // 设置默认开始日期为当前时间
    const currentDate = new Date().toISOString().split('T')[0];
    const finalStartDate = startDate || currentDate;
    
    // 验证结束日期不能早于开始日期
    if (endDate && endDate < finalStartDate) {
      newErrors.end_date = '结束日期不能早于开始日期';
    }
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    // 设置默认值
    const finalEndDate = endDate || null;
    
    if (!versions || saving) return;
    const authorizationData = {
      courses: selected,
      expected: Object.fromEntries(selected.map(id => [id, versions[id] ?? null])),
      start_date: finalStartDate,
      end_date: finalEndDate
    };
    
    onSubmit(authorizationData);
  };

  // 处理模态框外部点击关闭
  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  // 处理键盘事件
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div 
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={handleOverlayClick}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div className="bg-slate-800 text-white rounded-xl p-6 w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-4">
          <h3 className="text-xl font-semibold text-white">课程授权配置</h3>
          <button 
            onClick={onClose} 
            className="p-1.5 rounded-full text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
            aria-label="关闭"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className="space-y-6">
            {/* 用户信息 */}
            <div className="border-b border-slate-700 pb-4">
              <h4 className="text-sm font-medium text-slate-300 mb-3">用户信息</h4>
              <div className="flex items-center">
                <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-slate-300 text-sm mr-3">
                  {currentUser.user_name.charAt(0)}
                </div>
                <div>
                  <div className="text-base font-semibold text-white">{currentUser.user_name}</div>
                  <div className="text-sm text-slate-400">{currentUser.phone}</div>
                </div>
              </div>
            </div>
            
            {/* 当前课程信息 */}
            <div>
              <h4 className="text-sm font-medium text-slate-300 mb-3">当前课程</h4>
              {currentCourse ? (
                <div className="border border-slate-600 rounded-md p-4 bg-slate-700">
                  <div className="flex items-start gap-4">
                    {/* 课程封面 */}
                    <div className="w-24 h-16 flex-shrink-0">
                      {currentCourse.cover_image ? (
                        <img 
                          src={currentCourse.cover_image} 
                          alt={`${currentCourse.title} 封面`} 
                          className="w-full h-full object-cover rounded-md shadow-sm"
                          onError={(e) => {
                            // 图片加载失败时显示占位符
                            const target = e.target as HTMLImageElement;
                            target.style.display = 'none';
                            const placeholder = document.createElement('div');
                            placeholder.className = 'w-full h-full bg-slate-800 rounded-md flex items-center justify-center text-slate-400 text-xs border border-slate-600';
                            placeholder.textContent = '暂无封面';
                            target.parentNode?.appendChild(placeholder);
                          }}
                        />
                      ) : (
                        <div className="w-full h-full bg-slate-800 rounded-md flex items-center justify-center text-slate-400 text-xs border border-slate-600">
                          暂无封面
                        </div>
                      )}
                    </div>
                    
                    {/* 课程信息 */}
                    <div className="flex-1">
                      <h5 className="text-base font-semibold text-white mb-1">{currentCourse.title}</h5>
                      <p className="text-sm text-slate-300 mb-2">{currentCourse.description || '暂无课程介绍'}</p>
                      <div className="text-xs text-slate-400">
                        课程ID: {currentCourse.course_id}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center text-slate-400 py-4">
                  未找到当前课程信息
                </div>
              )}
            </div>
            
            {loadError && <p role="alert" className="text-red-300">{loadError}</p>}
            {courses.length > 1 && (
              <fieldset disabled={!versions || saving}>
                <legend className="text-sm font-medium">同时授权其他课程（可选）</legend>
                <p className="my-2 text-xs text-slate-300">所选课程将统一使用下方有效期，覆盖已有授权。未勾选的课程保持原样。</p>
                <div className="max-h-32 overflow-y-auto">
                  {courses.filter(c => c.course_id !== selectedCourseId).map(c => (
                    <label key={c.course_id} className="flex items-center gap-2 py-1 text-sm">
                      <input type="checkbox" checked={selected.includes(c.course_id)}
                        onChange={e => setSelected(e.target.checked
                          ? [...selected, c.course_id] : selected.filter(id => id !== c.course_id))} />
                      {c.title}{versions?.[c.course_id] && '（已有记录）'}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {/* 授权时间范围 */}
            <div>
              <h4 className="text-sm font-medium text-slate-300 mb-3">授权时间范围</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">开始日期（留空表示立即开始）</label>
                  <input 
                    type="date" 
                    className="w-full px-3 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    value={startDate || ''}
                    onChange={handleStartDateChange}
                    min={new Date().toISOString().split('T')[0]}
                  />
                  {errors.start_date && (
                    <div className="mt-1 text-xs text-red-400">{errors.start_date}</div>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">结束日期（可选，留空表示永久有效）</label>
                  <input 
                    type="date" 
                    className="w-full px-3 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                    value={endDate || ''}
                    onChange={handleEndDateChange}
                    min={startDate || new Date().toISOString().split('T')[0]}
                  />
                  {errors.end_date && (
                    <div className="mt-1 text-xs text-red-400">{errors.end_date}</div>
                  )}
                </div>
              </div>
              
              {/* 授权时长提示 */}
              <div className="mt-2 text-xs text-slate-400">
                按 UTC 日期计算，含起止日。{endDate ? `共 ${1 + Math.ceil((new Date(endDate).getTime() - new Date(startDate || new Date().toISOString().split('T')[0]).getTime()) / (1000 * 60 * 60 * 24))} 天` : '永久有效'}
              </div>
            </div>
          </div>
          
          {/* 操作按钮 */}
          <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-slate-700">
            <button 
              type="button" 
              className="px-5 py-2.5 rounded-lg border border-slate-600 bg-slate-700 text-slate-300 font-medium hover:bg-slate-600 transition-colors"
              onClick={onClose}
            >
              取消
            </button>
            <button 
              type="submit" disabled={!versions || saving}
              className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium hover:from-blue-500 hover:to-indigo-500 transition-all shadow hover:shadow-md"
            >
              {saving ? "保存中…" : "保存授权"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
