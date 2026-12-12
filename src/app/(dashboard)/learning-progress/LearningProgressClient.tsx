"use client";

import { useEffect, useState } from 'react';
import { useDashboardSession } from '@/components/dashboard/DashboardSession';
import type { LearningProgressStudentSummary as Student, LearningProgressVideo as Video } from '@/types/learning-progress';
import { BookOpenCheck, CheckCircle2, Clock3, Loader2, Search, Users } from 'lucide-react';

type Course = { course_id: string; title: string };
const emptyStats = { totalVideos: 0, totalStudents: 0, startedStudents: 0, completedVideos: 0, averagePercent: 0 };

const formatDate = (value: string | null) => value ? new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '尚未学习';

export default function LearningProgressClient() {
  const { revision } = useDashboardSession();
  const [current, setCurrent] = useState('');
  const [keyword, setKeyword] = useState('');
  const [refresh, setRefresh] = useState(0);
  // Keep only the user's selection and search, never the previous report or detail.
  return <ProgressReport key={revision + '-' + refresh} preferred={current} remember={setCurrent}
    keyword={keyword} setKeyword={setKeyword} refresh={() => setRefresh(n => n + 1)} />;
}

function ProgressReport({ preferred, remember, keyword, setKeyword, refresh }: {
  preferred: string; remember: (id: string) => void; keyword: string;
  setKeyword: (term: string) => void; refresh: () => void;
}) {
  const [initialCourse] = useState(preferred);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [stats, setStats] = useState(emptyStats);
  const [query, setQuery] = useState(keyword);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/learning-progress/courses', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('课程加载失败');
        return response.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        const list: Course[] = Array.isArray(data.courses) ? data.courses : [];
        setCourses(list);
        const next = list.find(item => item.course_id === initialCourse) ?? list[0];
        setCourseId(next?.course_id ?? '');
        remember(next?.course_id ?? '');
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '课程加载失败');
      });
    return () => controller.abort();
  }, [initialCourse, remember]);

  useEffect(() => {
    if (keyword === query) return;
    const timer = window.setTimeout(() => setQuery(keyword), 300);
    return () => window.clearTimeout(timer);
  }, [keyword, query]);

  useEffect(() => {
    // Abort the previous request immediately, including during the debounce interval.
    if (!courseId || keyword !== query) return;
    const controller = new AbortController();
    const loadProgress = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(`/api/courses/${courseId}/learning-progress?q=${encodeURIComponent(query)}&page=${page}`, { cache: 'no-store', signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || '学习进度加载失败');
        if (controller.signal.aborted) return;
        setStudents(data.students || []);
        setStats(data.stats || emptyStats);
        setPagination(data.pagination || { page: 1, total: 0, totalPages: 0 });
      } catch (reason) {
        if (controller.signal.aborted) return;
        setStudents([]);
        setStats(emptyStats);
        setError(reason instanceof Error ? reason.message : '学习进度加载失败');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadProgress();
    return () => controller.abort();
  }, [courseId, keyword, query, page]);

  useEffect(() => {
    if (!selectedStudent) return;
    const controller = new AbortController();
    const { signal } = controller;
    fetch(`/api/courses/${courseId}/users/${selectedStudent.userId}/learning-progress`, { cache: 'no-store', signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || '学生明细加载失败');
        if (!signal.aborted) setVideos(data.videos || []);
      })
      .catch((reason) => {
        if (signal.aborted) return;
        setSelectedStudent(null);
        setError(reason instanceof Error ? reason.message : '学生明细加载失败');
      })
      .finally(() => {
        if (!signal.aborted) setDetailLoading(false);
      });
    return () => controller.abort();
  }, [courseId, selectedStudent]);

  const openDetail = (student: Student) => {
    if (selectedStudent === student) return;
    setVideos([]);
    setError('');
    setDetailLoading(true);
    setSelectedStudent(student);
  };

  const changePage = (next: number) => {
    setSelectedStudent(null);
    setPage(next);
  };

  return (
    <section className="space-y-6 animate-fade-in">
      <header className="flex flex-col gap-4 border-b border-white/10 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-primary">Learning analytics</p>
          <h1 className="mt-2 text-2xl font-bold text-white">学习进度</h1>
          <p className="mt-1 text-sm text-muted">查看授权学生的课程播放进度与完成情况</p>
        </div>
        <button type="button" className="text-sm text-primary md:ml-auto" onClick={refresh}>刷新进度</button>
        <select value={courseId} onChange={(event) => { setStats(emptyStats); setStudents([]); setCourseId(event.target.value); remember(event.target.value); changePage(1); }} className="min-w-56 px-3 py-2 text-sm" aria-label="选择课程">
          {courses.length === 0 ? <option value="">暂无课程</option> : courses.map((course) => <option key={course.course_id} value={course.course_id}>{course.title}</option>)}
        </select>
      </header>

      {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</div>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<BookOpenCheck size={18} />} label="课程视频" value={stats.totalVideos} />
        <Metric icon={<Users size={18} />} label="有效学生" value={stats.totalStudents} />
        <Metric icon={<Clock3 size={18} />} label="已开始学习" value={stats.startedStudents} />
        <Metric icon={<CheckCircle2 size={18} />} label="平均播放进度" value={`${stats.averagePercent.toFixed(2)}%`} />
      </div>

      <div className="glass-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-white/10 p-4 md:flex-row md:items-center md:justify-between">
          <div><h2 className="font-semibold text-white">学生学习情况</h2><p className="text-xs text-muted">点击学生查看每个视频的播放明细</p></div>
          <label className="relative block w-full md:w-64"><Search size={15} className="absolute left-3 top-3 text-muted" /><input value={keyword} onChange={(event) => { setKeyword(event.target.value); changePage(1); }} placeholder="搜索学生" className="w-full py-2 pl-9 pr-3 text-sm" /></label>
        </div>
        {loading || keyword !== query ? <Loading /> : students.length === 0 ? <Empty text={courseId ? '暂无有效授权学生或还没有学习记录' : '请选择课程'} /> : (
          <><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-white/[0.03] text-xs text-muted"><tr><th className="px-4 py-3">学生</th><th className="px-4 py-3">整体进度</th><th className="px-4 py-3">完成视频</th><th className="px-4 py-3">最近学习</th><th className="px-4 py-3" /></tr></thead><tbody className="divide-y divide-white/5">{students.map((student) => <tr key={student.userId} className="hover:bg-white/[0.03]"><td className="px-4 py-3"><div className="flex items-center gap-3"><div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary">{student.userName.slice(0, 1)}</div><span className="font-medium text-white">{student.userName}</span></div></td><td className="px-4 py-3"><div className="flex items-center gap-3"><div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-primary" style={{ width: `${student.percent}%` }} /></div><span className="text-xs text-muted">{student.percent.toFixed(2)}%</span></div></td><td className="px-4 py-3 text-muted">{student.completedVideos} / {student.totalVideos}</td><td className="px-4 py-3 text-muted">{formatDate(student.lastViewedAt)}</td><td className="px-4 py-3 text-right"><button type="button" onClick={() => openDetail(student)} className="btn-secondary px-3 py-1.5 text-xs">查看明细</button></td></tr>)}</tbody></table></div><div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-muted"><span>共 {pagination.total} 名学生</span><div className="flex items-center gap-2"><button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)} className="btn-secondary px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">上一页</button><span>{pagination.page} / {Math.max(1, pagination.totalPages)}</span><button type="button" disabled={page >= pagination.totalPages} onClick={() => changePage(page + 1)} className="btn-secondary px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">下一页</button></div></div></>
        )}
      </div>

      {selectedStudent && <div className="glass-card overflow-hidden"><div className="flex items-center justify-between border-b border-white/10 p-4"><div><h2 className="font-semibold text-white">{selectedStudent.userName}的视频进度</h2><p className="text-xs text-muted">完成阈值为 95%</p></div><button type="button" onClick={() => setSelectedStudent(null)} className="btn-secondary px-3 py-1.5 text-xs">收起</button></div>{detailLoading ? <Loading /> : videos.length === 0 ? <Empty text="课程暂无视频" /> : <div className="divide-y divide-white/5">{videos.map((video) => <div key={video.videoId} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between"><div><p className="font-medium text-white">{video.title}</p><p className="text-xs text-muted">{video.chapterGroup || '未分类'} · {video.lastViewedAt ? `最后学习 ${formatDate(video.lastViewedAt)}` : '未开始'}</p></div><div className="flex items-center gap-3"><span className={video.completed ? 'text-emerald-300' : 'text-muted'}>{video.completed ? '已完成' : `${video.percent.toFixed(2)}%`}</span><div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/10"><div className={video.completed ? 'h-full rounded-full bg-emerald-400' : 'h-full rounded-full bg-primary'} style={{ width: `${video.percent}%` }} /></div></div></div>)}</div>}</div>}
    </section>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) { return <div className="glass-card flex items-center gap-3 p-4"><div className="rounded-lg bg-primary/15 p-2 text-primary">{icon}</div><div><p className="text-xs text-muted">{label}</p><p className="mt-1 text-xl font-semibold text-white">{value}</p></div></div>; }
function Loading() { return <div className="flex items-center justify-center gap-2 p-12 text-sm text-muted"><Loader2 size={18} className="animate-spin" />加载中</div>; }
function Empty({ text }: { text: string }) { return <div className="p-12 text-center text-sm text-muted">{text}</div>; }
