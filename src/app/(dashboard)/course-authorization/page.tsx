"use client";
import { LazyImage } from "@/components/LazyImage";
import { useState, useEffect } from 'react';
import { useDashboardSession } from '@/components/dashboard/DashboardSession';
import { useDashboardPage } from '@/hooks/useDashboardPage';
import { Pager } from '@/components/dashboard/Pager';
import { CourseSidebar } from './components/CourseSidebar';
import { UserTable, type GrantUser } from './components/UserTable';
import { UserAddModal } from './components/UserAddModal';
import { CourseAuthorizationModal } from './components/CourseAuthorizationModal';

// 定义课程数据类型
interface Course {
  course_id: string;
  title: string;
  description?: string;
  cover_image?: string | null;
  created_at: string;
  owner_id: string;
  onshow?: boolean;
}

// 定义通知消息类型
interface Notification {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

/**
 * 用户课程授权管理页面
 * 主要功能：管理客户用户和课程授权关系
 */
export default function CourseAuthorizationPage() {
  const { revision } = useDashboardSession();
  const [catalog, setCatalog] = useState<{ revision: number; courses: Course[] }>();
  const courses = catalog?.revision === revision ? catalog.courses : [];
  const [activeTab, setActiveTab] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [term, setTerm] = useState('');
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<GrantUser>();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [saving, setSaving] = useState(false);
  const [courseError, setCourseError] = useState('');
  const endpoint = catalog?.revision === revision && activeTab ? `/api/courses/${activeTab}/users` : null;
  const { rows, pagination, loading, goTo, error, reload } = useDashboardPage<GrantUser>(
    endpoint ? `${endpoint}?q=${encodeURIComponent(term)}` : null,
  );

  useEffect(() => {
    const timer = setTimeout(() => setTerm(searchKeyword.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchKeyword]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/courses', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data)) throw new Error('课程列表加载失败');
        if (controller.signal.aborted) return;
        setCatalog({ revision, courses: data });
        setCourseError('');
        setSelectedUser(undefined);
        setIsAddUserModalOpen(false);
        setActiveTab(previous => data.some((c: Course) => c.course_id === previous) ? previous : data[0]?.course_id ?? '');
      })
      .catch(() => { if (!controller.signal.aborted) setCourseError('课程列表加载失败'); });
    return () => controller.abort();
  }, [revision]);

  if (catalog?.revision !== revision) {
    return courseError ? <p role="alert">{courseError}</p> : <p>正在加载课程…</p>;
  }

  const handleTabChange = (courseId: string) => {
    if (saving) return;
    setActiveTab(courseId);
    setSelectedUser(undefined);
    setSearchKeyword('');
    setTerm('');
  };

  async function save(userId: string, method: 'PUT' | 'POST' | 'DELETE', body?: object, version?: string) {
    if (!endpoint || saving) return;
    setSaving(true);
    const notify = (message: string, type: Notification['type']) => {
      const id = crypto.randomUUID();
      setNotifications([{ message, type, id }]);
      setTimeout(() => setNotifications(prev => prev.filter(n => n.id !== id)), 5000);
    };
    try {
      const res = await fetch(method === 'POST' ? endpoint : `${endpoint}/${userId}/authorizations`, {
        method, headers: { 'Content-Type': 'application/json', ...(version ? { 'If-Match': `"${version}"` } : {}) },
        body: body && JSON.stringify(body),
      });
      const result = await res.json();
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) {
          setSelectedUser(undefined);
          reload();
        }
        throw new Error(method === 'POST' && res.status === 409 ? '该学员已在当前课程中' : result.error || '操作失败');
      }
      setSelectedUser(undefined);
      setIsAddUserModalOpen(false);
      if (method === 'POST') {
        setSearchKeyword('');
        setTerm('');
        goTo(1);
      } else reload();
      notify(method === 'DELETE' ? '已删除授权记录' : method === 'POST' ? '学员已添加，请设置授权' : '授权已更新', 'success');
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : '操作失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen">


      {/* 主内容区 */}
      <div className="container mx-auto space-y-6">
        {/* 两栏布局 */}
        <div className="grid grid-cols-12 gap-6 items-stretch">
          {/* 左侧课程列表 - 应用glass-panel样式 */}
          <div className="col-span-3 h-full">
            <CourseSidebar
              courses={courses}
              activeTab={activeTab}
              onTabChange={handleTabChange}
            />
          </div>

          {/* 右侧内容区域 */}
          <div className="col-span-9 space-y-6">
            {/* 课程信息项 - 变窄右置 */}
            <section className="glass-panel shadow-border p-6 col-span-6 ml-auto">
              {(() => {
                const activeCourse = courses.find(course => course.course_id === activeTab);
                return (
              <div className="flex items-center space-x-6">
                {/* 课程封面 */}
                {activeCourse?.cover_image ? (
                  <LazyImage src={activeCourse.cover_image} alt={`${activeCourse.title} 封面`} width={160} height={96}
                    className="w-40 h-24 rounded-md" priority errorPlaceholder="暂无封面" />
                ) : (
                  <div className="w-40 h-24 bg-white/10 rounded-md flex items-center justify-center">
                    <span className="text-white/60 text-sm">暂无封面</span>
                  </div>
                )}

                {/* 课程标题和介绍 */}
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <h3 className="text-lg font-semibold text-white">{activeCourse?.title || '未选择课程'}</h3>
                  </div>
                  {activeCourse?.description && (
                    <p className="mt-1 text-sm text-white/80 line-clamp-2">{activeCourse.description}</p>
                  )}

                </div>
              </div>
                );
              })()}
            </section>

            {/* 右侧用户管理区 - 应用glass-panel样式 */}
            <div className="glass-panel shadow-border rounded-lg overflow-hidden">
              {/* 操作栏 - 搜索框和添加用户按钮 */}
              <div className="flex justify-between items-center bg-white/5 px-6 py-3 border-b border-white/5">
                <input
                  type="text"
                  placeholder="搜索姓名或手机号"
                  className="px-3 py-2 border border-white/10 rounded-md bg-white/5 text-white focus:outline-none focus:ring-2 focus:ring-primary"
                  value={searchKeyword}
                  onChange={e => setSearchKeyword(e.target.value)}
                />
                <button
                  className="px-4 py-2 bg-blue-600/80 hover:bg-blue-600 text-white font-medium rounded-lg shadow hover:bg-blue-600/90 transition-colors text-sm"
                  disabled={!activeTab || saving}
                  onClick={() => setIsAddUserModalOpen(true)}
                >
                  + 添加用户
                </button>
              </div>

              {/* 用户表格 */}
              {courseError || error ? (
                <p className="p-5" role="alert">{courseError || error}</p>
              ) : loading || searchKeyword.trim() !== term ? (
                <p className="p-5">正在加载学员…</p>
              ) : (
                <>
                  <UserTable users={rows} disabled={saving}
                    onDelete={user => save(user.user_id, 'DELETE', undefined, user.version)}
                    onAuthorize={setSelectedUser}
                    onRemovePermission={user => save(user.user_id, 'PUT', {
                      status: 'revoked', courses: [activeTab], expected: { [activeTab]: user.version },
                    })}
                  />
                  <Pager pagination={pagination} onPage={goTo} disabled={saving} />
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {isAddUserModalOpen && <UserAddModal
        isOpen
        onClose={() => { if (!saving) setIsAddUserModalOpen(false); }}
        onSubmit={({ user_id }) => save(user_id, 'POST', { user_id })}
      />}

      {selectedUser && <CourseAuthorizationModal
        saving={saving}
        onClose={() => { if (!saving) setSelectedUser(undefined); }}
        onSubmit={data => save(selectedUser.user_id, 'PUT', { ...data, status: 'active' })}
        user={selectedUser} courses={courses} selectedCourseId={activeTab}
      />}

      {/* 通知消息 */}
      <div className="fixed top-4 right-4 z-50 space-y-2">
        {notifications.map(notification => (
          <div
            key={notification.id}
            className={`px-4 py-3 rounded-md shadow-lg flex items-center justify-between transition-all duration-300 transform translate-x-0 opacity-100 ${notification.type === 'success' ? 'bg-green-100 text-green-800' : notification.type === 'error' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}
          >
            <span>{notification.message}</span>
            <button
              className="ml-4 text-sm font-medium hover:underline"
              onClick={() => setNotifications(prev => prev.filter(n => n.id !== notification.id))}
            >
              关闭
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
