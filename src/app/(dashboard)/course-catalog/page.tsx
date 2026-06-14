"use client";
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { ToastNotification } from '@/components/ToastNotification';
import CustomSelect from '@/components/CustomSelect';

const CourseCreateModal = dynamic(
  () => import('@/components/videos/CourseCreateModal').then((mod) => mod.CourseCreateModal),
  { ssr: false }
);
const VideoUploadModal = dynamic(
  () => import('@/components/videos/VideoUploadModal').then((mod) => mod.VideoUploadModal),
  { ssr: false }
);
const ChapterEditModalNew = dynamic(() => import('@/components/videos/ChapterEditModalNew'), {
  ssr: false,
});
const CoursePreviewModal = dynamic(
  () => import('./components/CoursePreviewModal').then((mod) => mod.CoursePreviewModal),
  { ssr: false }
);

// 定义章节分类数据类型
interface ChapterCategory {
  id: string;
  chapters_category: string;
  chapters_sort: number;
  course_id: string;
  created_at: string;
}

// 定义章节数据类型
interface Chapter {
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
  course_id?: string; // 添加课程ID字段
  chapters_sort?: number;
  // 转码相关字段
  transcoding_status?: string;
  transcoding_task_id?: string;
  transcoding_error?: string | null;
}

// 定义课程数据类型
interface Course {
  course_id: string;
  title: string;
  description: string;
  created_at: string;
  owner_id: string;
  sort_number?: number | null;
  cover_image?: string | null;
  onshow?: boolean | null;
  is_free?: boolean | null;
}

// 定义按章节分类分组的章节数据类型
interface ChaptersByCategory {
  category: ChapterCategory;
  chapters: Chapter[];
}

// 时间格式化函数，将ISO格式转换为更紧凑的mm-dd hh:mm格式
const formatDateTime = (isoString: string) => {
  const date = new Date(isoString);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hours}:${minutes}`;
};

export default function CourseCatalogPage() {
  // 新增章节模态框相关状态
  const [showNewChapterModal, setShowNewChapterModal] = useState(false);
  const [newChapterName, setNewChapterName] = useState('');
  const [loadingModal, setLoadingModal] = useState(false);
  const [nameError, setNameError] = useState('');
  // 下拉框状态管理
  const [selectValues, setSelectValues] = useState<{ [key: string]: string }>({});
  // 编辑章节相关状态
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  // 双击编辑章节名称相关状态
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingChapterName, setEditingChapterName] = useState('');
  const [editNameError, setEditNameError] = useState('');
  // 章节分类编辑相关状态
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [editingCategoryError, setEditingCategoryError] = useState('');
  const [showEditCategoryModal, setShowEditCategoryModal] = useState(false);

  // 处理章节名称输入变化
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setNewChapterName(value);

    // 验证章节名称
    if (!value.trim()) {
      setNameError('章节名称不能为空');
    } else if (value.length > 50) {
      setNameError('章节名称不能超过50个字符');
    } else {
      setNameError('');
    }
  };

  // 处理保存编辑的章节名称
  const handleSaveChapterName = async (chapterId: string) => {
    // 验证章节名称
    if (!editingChapterName.trim()) {
      setEditNameError('章节名称不能为空');
      return;
    }

    if (editingChapterName.length > 50) {
      setEditNameError('章节名称不能超过50个字符');
      return;
    }

    setIsUpdatingCategory(true);
    setError(null);

    try {
      // 查找原章节名称
      const chapter = chapters.find(ch => ch.id === chapterId);
      if (!chapter) {
        setEditNameError('章节不存在');
        return;
      }

      const newChapterName = editingChapterName.trim();

      // 如果章节名称已更改
      if (chapter.chapter_group !== newChapterName) {
        // 使用连锁更新接口更新章节分类
        const controller = getAbortController('saveChapterName');
        const response = await fetchWithTimeout(`/api/courses/${activeTab}/chapters_category`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            oldName: chapter.chapter_group,
            newName: newChapterName
          }),
          signal: controller.signal
        });

        const data = await response.json();

        if (!data.error) {
          // 更新成功，关闭编辑状态
          setEditingChapterId(null);

          // 本地更新章节分类数据，避免重新加载
          setChapterCategories(prev => prev.map(category =>
            category.chapters_category === chapter.chapter_group
              ? { ...category, chapters_category: newChapterName }
              : category
          ));

          // 本地更新章节数据中的章节分类名称
          setChapters(prev => prev.map(ch =>
            ch.chapter_group === chapter.chapter_group
              ? { ...ch, chapter_group: newChapterName, chapters_category: newChapterName }
              : ch
          ));

          setToast({ message: '章节名称更新成功', type: 'success' });
        } else {
          setEditNameError(data.error || '更新失败');
        }
      } else {
        // 名称未更改，直接关闭编辑状态
        setEditingChapterId(null);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.log('更新章节名称请求已取消');
      } else {
        console.error('更新章节名称失败:', error);
        setEditNameError('更新失败，请稍后重试');
      }
    } finally {
      setIsUpdatingCategory(false);
    }
  };

  // 处理章节分类编辑
  const handleCategoryEdit = (categoryId: string, categoryName: string) => {
    setEditingCategoryId(categoryId);
    setEditingCategoryName(categoryName);
    setEditingCategoryError('');
    setShowEditCategoryModal(true);
  };

  // 处理章节分类删除
  const handleCategoryDelete = async (categoryId: string, courseCount: number) => {
    if (courseCount > 0) {
      setToast({ message: '该章节分类下仍有关联课程，请先移除所有关联课程后再尝试删除', type: 'error' });
      return;
    }

    if (confirm('确定要删除该章节分类吗？')) {
      setIsUpdatingCategory(true);
      setError(null);

      try {
        const controller = getAbortController('deleteCategory');
        const response = await fetchWithTimeout(`/api/courses/${activeTab}/chapters_category`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            id: categoryId
          }),
          signal: controller.signal
        });

        if (response.ok) {
          // 本地更新章节分类数据，避免重新加载
          setChapterCategories(prev => prev.filter(category => category.id !== categoryId));
          setToast({ message: '章节分类删除成功', type: 'success' });
        } else {
          const data = await response.json();
          setToast({ message: '删除失败: ' + (data.error || '未知错误'), type: 'error' });
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          console.log('删除章节分类请求已取消');
        } else {
          console.error('删除章节分类失败:', error);
          setToast({ message: '删除失败，请稍后重试', type: 'error' });
        }
      } finally {
        setIsUpdatingCategory(false);
      }
    }
  };

  // 处理编辑分类名称保存
  const handleSaveCategoryName = async () => {
    // 验证分类名称
    if (!editingCategoryName.trim()) {
      setEditingCategoryError('章节分类名称不能为空');
      return;
    }

    if (editingCategoryName.length > 50) {
      setEditingCategoryError('章节分类名称不能超过50个字符');
      return;
    }

    if (!editingCategoryId || !activeTab) {
      setEditingCategoryError('编辑信息不完整');
      return;
    }

    setIsUpdatingCategory(true);
    setError(null);

    try {
      const controller = getAbortController('saveCategoryName');
      const response = await fetchWithTimeout(`/api/courses/${activeTab}/chapters_category`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: editingCategoryId,
          chapters_category: editingCategoryName.trim()
        }),
        signal: controller.signal
      });

      const data = await response.json();

      if (!data.error) {
        // 更新成功，关闭编辑模态框
        setShowEditCategoryModal(false);

        // 本地更新章节分类数据，避免重新加载
        const updatedCategoryName = editingCategoryName.trim();

        // 更新章节分类列表
        setChapterCategories(prev => prev.map(category =>
          category.id === editingCategoryId
            ? { ...category, chapters_category: updatedCategoryName }
            : category
        ));

        // 更新章节数据中的章节分类名称
        setChapters(prev => prev.map(ch =>
          ch.category_id === editingCategoryId
            ? { ...ch, chapters_category: updatedCategoryName }
            : ch
        ));

        setToast({ message: '章节分类名称更新成功', type: 'success' });
      } else {
        setEditingCategoryError(data.error || '更新失败');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.log('更新章节分类名称请求已取消');
      } else {
        console.error('更新章节分类名称失败:', error);
        setEditingCategoryError('更新失败，请稍后重试');
      }
    } finally {
      setIsUpdatingCategory(false);
    }
  };

  // 关闭分类编辑模态框
  const closeEditCategoryModal = () => {
    setShowEditCategoryModal(false);
    setEditingCategoryId(null);
    setEditingCategoryName('');
    setEditingCategoryError('');
  };

  // 处理编辑分类模态框键盘事件
  const handleEditCategoryKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeEditCategoryModal();
    } else if (e.key === 'Enter' && !e.shiftKey && editingCategoryName.trim() && !editingCategoryError) {
      handleSaveCategoryName();
    }
  };

  // 处理取消编辑章节名称
  const handleCancelEdit = () => {
    setEditingChapterId(null);
    setEditNameError('');
  };

  // 处理添加新章节
  const handleAddNewChapter = async () => {
    // 验证表单
    if (!newChapterName.trim()) {
      setNameError('章节名称不能为空');
      return;
    }

    if (newChapterName.length > 50) {
      setNameError('章节名称不能超过50个字符');
      return;
    }

    if (!activeTab) {
      setToast({ message: '请先选择课程', type: 'error' });
      return;
    }

    setLoadingModal(true);
    setIsAddingChapter(true);
    setError(null);

    try {
      const controller = getAbortController('addChapter');
      const response = await fetchWithTimeout(`/api/courses/${activeTab}/chapters`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          chapter_group: newChapterName.trim(),
          type: 'category' // 添加类型标识，用于区分章节分类和视频章节
        }),
        signal: controller.signal
      });

      const data = await response.json();

      if (!data.error) {
        setToast({ message: '章节添加成功', type: 'success' });
        resetModal();

        // 清除当前课程的缓存，确保下次加载最新数据
        if (activeTab) {
          handleCourseUpdated(activeTab);
        }
      } else {
        setToast({ message: `章节添加失败: ${data.error || '未知错误'}`, type: 'error' });
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.log('添加章节请求已取消');
      } else {
        console.error('添加章节失败:', error);
        setToast({ message: '章节添加失败，请稍后重试', type: 'error' });
      }
    } finally {
      setLoadingModal(false);
      setIsAddingChapter(false);
    }
  };

  // 重置模态框
  const resetModal = () => {
    setShowNewChapterModal(false);
    setNewChapterName('');
    setNameError('');
  };

  // 关闭模态框
  const closeModal = () => {
    // 如果有未保存的内容，提示用户
    if (newChapterName) {
      if (window.confirm('确定要关闭吗？未保存的内容将会丢失。')) {
        resetModal();
      }
    } else {
      resetModal();
    }
  };

  // 处理模态框键盘事件
  const handleModalKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeModal();
    } else if (e.key === 'Enter' && !e.shiftKey && !loadingModal && newChapterName.trim() && !nameError) {
      handleAddNewChapter();
    }
  };

  const router = useRouter();
  const [activeTab, setActiveTab] = useState<string>('');
  const [userInfo, setUserInfo] = useState({ nickname: '', avatarUrl: '' });
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [chapterCategories, setChapterCategories] = useState<ChapterCategory[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true); // 仅用于课程列表加载
  const [chaptersLoading, setChaptersLoading] = useState(false); // 仅用于章节数据加载
  const [currentCourse, setCurrentCourse] = useState<Course | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<any>(null);
  const [userId, setUserId] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  // 加载状态变量
  const [isSavingChapter, setIsSavingChapter] = useState(false);
  const [isDeletingChapter, setIsDeletingChapter] = useState(false);
  const [isAddingChapter, setIsAddingChapter] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [isUpdatingCategory, setIsUpdatingCategory] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [isCourseReordering, setIsCourseReordering] = useState(false);

  // 错误状态变量
  const [error, setError] = useState<string | null>(null);

  // Toast通知状态
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // 章节分类展开/折叠状态
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  // 拖拽排序相关状态
  const [draggedChapter, setDraggedChapter] = useState<Chapter | null>(null);
  const [draggedCategory, setDraggedCategory] = useState<ChapterCategory | null>(null);
  const [dragOverChapter, setDragOverChapter] = useState<Chapter | null>(null);
  const [dragOverCategory, setDragOverCategory] = useState<ChapterCategory | null>(null);
  const [dragOverPosition, setDragOverPosition] = useState<'before' | 'after' | null>(null);
  const [draggedCourseId, setDraggedCourseId] = useState<string | null>(null);
  const [dragOverCourseId, setDragOverCourseId] = useState<string | null>(null);
  const [dragOverCoursePosition, setDragOverCoursePosition] = useState<'before' | 'after' | null>(null);

  // AbortController实例，用于取消请求
  const abortControllersRef = useRef<Record<string, AbortController>>({});
  const activeTabRef = useRef('');

  // 转码轮询相关状态
  const [pollingInterval, setPollingInterval] = useState<NodeJS.Timeout | null>(null);
  const [processingChapters, setProcessingChapters] = useState<string[]>([]);

  // 缓存已加载的课程章节数据
  const [chapterCache, setChapterCache] = useState<Record<string, { chapters: Chapter[]; categories: ChapterCategory[] }>>({});

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const applyCourseList = useCallback((loadedCourses: Course[], preferredCourseId?: string) => {
    setCourses(loadedCourses);

    if (loadedCourses.length === 0) {
      setActiveTab('');
      setCurrentCourse(null);
      return;
    }

    const currentActiveTab = activeTabRef.current;
    const nextCourseId =
      (preferredCourseId && loadedCourses.some((course) => course.course_id === preferredCourseId) && preferredCourseId)
      || (currentActiveTab && loadedCourses.some((course) => course.course_id === currentActiveTab) && currentActiveTab)
      || loadedCourses[0].course_id;

    setActiveTab(nextCourseId);
    setCurrentCourse(loadedCourses.find((course) => course.course_id === nextCourseId) || loadedCourses[0]);
  }, []);

  // 获取课程列表
  useEffect(() => {
    const fetchCourses = async () => {
      if (!userId) {
        return
      }
      try {
        setCoursesLoading(true);
        const response = await fetch('/api/courses', { cache: 'no-store' });
        if (response.ok) {
          const data = await response.json();
          const mine = data.filter((c: Course) => c.owner_id === userId)
          applyCourseList(mine);
        }
      } catch (error) {
        console.error('获取课程列表失败:', error);
      } finally {
        setCoursesLoading(false);
      }
    };

    fetchCourses();
  }, [applyCourseList, userId]);

  // 处理标签切换
  const handleTabChange = (courseId: string) => {
    setActiveTab(courseId);
    // 查找当前选中的课程
    const selectedCourse = courses.find(course => course.course_id === courseId);
    if (selectedCourse) {
      setCurrentCourse(selectedCourse);
      // 从缓存中获取数据，避免重复请求
      const cachedData = chapterCache[courseId];
      if (cachedData) {
        setChapters(cachedData.chapters);
        setChapterCategories(cachedData.categories);
        // 初始化所有章节分类为展开状态
        const initialExpanded: Record<string, boolean> = {};
        cachedData.categories.forEach((category: ChapterCategory) => {
          initialExpanded[category.id] = true;
        });
        setExpandedCategories(initialExpanded);
      } else {
        // 缓存中没有数据，加载新数据
        setChapters([]);
        setChapterCategories([]);
        loadChaptersByCourseId(courseId);
      }
    }
  };

  const resetCourseDragState = () => {
    setDraggedCourseId(null);
    setDragOverCourseId(null);
    setDragOverCoursePosition(null);
  };

  const handleCourseDragStart = (e: React.DragEvent<HTMLLIElement>, course: Course) => {
    if (isCourseReordering) {
      e.preventDefault();
      return;
    }

    setDraggedCourseId(course.course_id);
    e.dataTransfer.effectAllowed = 'move';
    e.currentTarget.classList.add('opacity-50');
  };

  const handleCourseDragOver = (e: React.DragEvent<HTMLLIElement>, course: Course) => {
    if (!draggedCourseId || draggedCourseId === course.course_id) {
      return;
    }

    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    setDragOverCourseId(course.course_id);
    setDragOverCoursePosition(y < rect.height / 2 ? 'before' : 'after');
    e.dataTransfer.dropEffect = 'move';
  };

  const handleCourseDragLeave = (courseId: string) => {
    if (dragOverCourseId === courseId) {
      setDragOverCourseId(null);
      setDragOverCoursePosition(null);
    }
  };

  const handleCourseDragEnd = (e: React.DragEvent<HTMLLIElement>) => {
    e.currentTarget.classList.remove('opacity-50');
    resetCourseDragState();
  };

  const handleCourseDrop = async (e: React.DragEvent<HTMLLIElement>, targetCourse: Course) => {
    e.preventDefault();
    e.stopPropagation();

    if (!draggedCourseId || draggedCourseId === targetCourse.course_id) {
      resetCourseDragState();
      return;
    }

    const originalCourses = courses.map((course) => ({ ...course }));
    const originalSortMap = new Map(
      courses.map((course, index) => [course.course_id, course.sort_number ?? index + 1]),
    );
    const reorderedBase = courses.map((course) => ({ ...course }));
    const draggedIndex = reorderedBase.findIndex((course) => course.course_id === draggedCourseId);
    const targetIndex = reorderedBase.findIndex((course) => course.course_id === targetCourse.course_id);

    if (draggedIndex === -1 || targetIndex === -1) {
      resetCourseDragState();
      return;
    }

    const [draggedCourse] = reorderedBase.splice(draggedIndex, 1);
    const nextTargetIndex = reorderedBase.findIndex((course) => course.course_id === targetCourse.course_id);
    const insertIndex = dragOverCoursePosition === 'before' ? nextTargetIndex : nextTargetIndex + 1;
    reorderedBase.splice(insertIndex, 0, draggedCourse);

    const reorderedCourses = reorderedBase.map((course, index) => ({
      ...course,
      sort_number: index + 1,
    }));
    const updates = reorderedCourses
      .filter((course) => originalSortMap.get(course.course_id) !== course.sort_number)
      .map((course) => ({
        course_id: course.course_id,
        sort_number: course.sort_number || 1,
      }));

    if (updates.length === 0) {
      resetCourseDragState();
      return;
    }

    setIsCourseReordering(true);
    setCourses(reorderedCourses);
    if (activeTab) {
      setCurrentCourse(reorderedCourses.find((course) => course.course_id === activeTab) || null);
    }

    try {
      const controller = getAbortController('reorderCourses');
      const response = await fetchWithTimeout('/api/courses/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates }),
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || payload.success === false) {
        throw new Error(payload.error || '课程排序更新失败');
      }

      setToast({ message: '课程排序更新成功', type: 'success' });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.log('课程排序更新请求已取消');
      } else {
        console.error('课程排序更新失败:', error);
        setToast({
          message: `课程排序更新失败: ${error instanceof Error ? error.message : '未知错误'}`,
          type: 'error',
        });
      }
      setCourses(originalCourses);
      if (activeTab) {
        setCurrentCourse(originalCourses.find((course) => course.course_id === activeTab) || null);
      }
    } finally {
      setIsCourseReordering(false);
      resetCourseDragState();
    }
  };

  // 切换课程上架状态
  const toggleCourseOnshow = async (courseId: string, nextValue: boolean) => {
    try {
      const controller = getAbortController('toggleCourseOnshow');
      const res = await fetchWithTimeout(`/api/courses/${courseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onshow: nextValue }),
        signal: controller.signal
      })
      const json = await res.json()
      if (!res.ok) {
        setToast({ message: json.error || '更新上架状态失败', type: 'error' })
        return
      }
      setCourses(prev => prev.map(c => c.course_id === courseId ? { ...c, onshow: nextValue } : c))
      if (currentCourse && currentCourse.course_id === courseId) {
        setCurrentCourse({ ...currentCourse, onshow: nextValue } as any)
      }
      // 清除该课程的缓存，确保下次加载最新数据
      handleCourseUpdated(courseId);
      setToast({ message: '课程上架状态更新成功', type: 'success' })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        console.log('更新上架状态请求已取消');
      } else {
        setToast({ message: '更新上架状态失败', type: 'error' })
      }
    }
  }

  // 切换课程免费状态
  const toggleCourseIsFree = async (courseId: string, nextValue: boolean) => {
    try {
      const controller = getAbortController('toggleCourseIsFree');
      const res = await fetchWithTimeout(`/api/courses/${courseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_free: nextValue }),
        signal: controller.signal
      })
      const json = await res.json()
      if (!res.ok) {
        setToast({ message: json.error || '更新免费状态失败', type: 'error' })
        return
      }
      setCourses(prev => prev.map(c => c.course_id === courseId ? { ...c, is_free: nextValue } : c))
      if (currentCourse && currentCourse.course_id === courseId) {
        setCurrentCourse({ ...currentCourse, is_free: nextValue } as any)
      }
      // 清除该课程的缓存，确保下次加载最新数据
      handleCourseUpdated(courseId);
      setToast({ message: nextValue ? '课程已设为免费' : '课程已取消免费', type: 'success' })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        console.log('更新免费状态请求已取消');
      } else {
        setToast({ message: '更新免费状态失败', type: 'error' })
      }
    }
  }

  // 重新组织章节数据，按章节分类分组
  const chaptersByCategory = useMemo(() => {
    // 按章节分类分组章节数据
    const grouped: Record<string, Chapter[]> = {};
    const uncategorizedChapters: Chapter[] = [];

    // 初始化分组对象
    chapterCategories.forEach(category => {
      grouped[category.id] = [];
    });

    // 将章节分配到对应的分类中
    chapters.forEach(chapter => {
      if (chapter.category_id && grouped[chapter.category_id]) {
        grouped[chapter.category_id].push(chapter);
      } else {
        // 没有分类的章节单独处理
        uncategorizedChapters.push(chapter);
      }
    });

    // 对每个分类内的章节按chapter_number排序
    Object.keys(grouped).forEach(categoryId => {
      grouped[categoryId].sort((a, b) => (a.chapter_number || 0) - (b.chapter_number || 0));
    });

    // 对未分类章节按chapter_number排序
    uncategorizedChapters.sort((a, b) => (a.chapter_number || 0) - (b.chapter_number || 0));

    // 按章节分类的chapters_sort排序，生成最终的分组数据
    const result = chapterCategories
      .sort((a, b) => a.chapters_sort - b.chapters_sort)
      .map(category => ({
        category,
        chapters: grouped[category.id] || []
      }));

    // 添加未分类章节分组
    if (uncategorizedChapters.length > 0) {
      // 创建一个虚拟的未分类章节分类
      const uncategorizedCategory: ChapterCategory = {
        id: 'uncategorized',
        chapters_category: '未分类',
        chapters_sort: 0,
        course_id: activeTab,
        created_at: new Date().toISOString()
      };

      // 添加到结果数组的最前面
      result.unshift({
        category: uncategorizedCategory,
        chapters: uncategorizedChapters
      });
    }

    return result;
  }, [chapters, chapterCategories, activeTab]);

  // 根据课程ID加载章节数据
  const loadChaptersByCourseId = useCallback(async (courseId: string) => {
    try {
      setChaptersLoading(true);
      const controller = getAbortController('loadChapters');
      const response = await fetchWithTimeout(`/api/courses/${courseId}/chapters`, {
        signal: controller.signal,
        cache: 'no-store'
      });
      if (response.ok) {
        const data = await response.json();
        // 获取原始章节数据
        const rawChapters = data.chapters || [];
        const categories = data.categories || [];

        // 缓存数据
        setChapterCache(prev => ({
          ...prev,
          [courseId]: { chapters: rawChapters, categories }
        }));

        // 设置章节数据
        if (courseId !== activeTab) return;
        setChapters(rawChapters);
        setChapterCategories(categories as ChapterCategory[]);

        // 初始化所有章节分类为展开状态
        const initialExpanded: Record<string, boolean> = {};
        categories.forEach((category: ChapterCategory) => {
          initialExpanded[category.id] = true;
        });
        setExpandedCategories(initialExpanded);
      } else {
        console.error('加载章节数据失败:', await response.text());
        // 即使响应错误，也优先使用缓存数据
        if (courseId === activeTab) {
          const cachedData = chapterCache[courseId];
          if (cachedData) {
            // 如果缓存中有数据，使用缓存数据，不显示错误
            setChapters(cachedData.chapters);
            setChapterCategories(cachedData.categories);
            const initialExpanded: Record<string, boolean> = {};
            cachedData.categories.forEach((category: ChapterCategory) => {
              initialExpanded[category.id] = true;
            });
            setExpandedCategories(initialExpanded);
          }
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        // 请求被取消，这是预期行为，不显示错误
        console.log('加载章节数据请求已取消');
        // 检查缓存中是否有数据
        if (courseId === activeTab) {
          const cachedData = chapterCache[courseId];
          if (cachedData) {
            // 如果当前课程是激活状态且有缓存数据，使用缓存数据
            setChapters(cachedData.chapters);
            setChapterCategories(cachedData.categories);
            const initialExpanded: Record<string, boolean> = {};
            cachedData.categories.forEach((category: ChapterCategory) => {
              initialExpanded[category.id] = true;
            });
            setExpandedCategories(initialExpanded);
          }
        }
      } else {
        console.error('加载章节数据失败:', error);
        // 其他错误情况下，也优先使用缓存数据，不显示错误
        if (courseId === activeTab) {
          const cachedData = chapterCache[courseId];
          if (cachedData) {
            // 如果缓存中有数据，使用缓存数据，不显示错误
            setChapters(cachedData.chapters);
            setChapterCategories(cachedData.categories);
            const initialExpanded: Record<string, boolean> = {};
            cachedData.categories.forEach((category: ChapterCategory) => {
              initialExpanded[category.id] = true;
            });
            setExpandedCategories(initialExpanded);
          }
        }
      }
    } finally {
      setChaptersLoading(false);
    }
  }, [activeTab, chapterCache]);

  // 当课程信息修改时，更新缓存并刷新
  const handleCourseUpdated = useCallback((courseId: string) => {
    // 清除该课程的缓存
    setChapterCache(prev => {
      const { [courseId]: _, ...rest } = prev;
      return rest;
    });
    // 如果当前激活的是该课程，重新加载数据
    if (activeTab === courseId) {
      loadChaptersByCourseId(courseId);
    }
  }, [activeTab, loadChaptersByCourseId]);

  // 当课程加载完成且有选中课程时，加载章节数据
  useEffect(() => {
    if (activeTab && courses.length > 0) {
      loadChaptersByCourseId(activeTab);
    }
  }, [activeTab, courses]);



  // 处理修改操作
  const handleEdit = useCallback((chapterId: string) => {
    // 查找对应的章节
    const chapter = chapters.find(ch => ch.id === chapterId);
    if (chapter) {
      setSelectedChapter(chapter);
      setIsEditModalOpen(true);
    }
  }, [chapters]);

  // 切换章节分类展开/折叠状态
  const toggleCategoryExpanded = useCallback((categoryId: string) => {
    setExpandedCategories(prev => ({
      ...prev,
      [categoryId]: !prev[categoryId]
    }));
  }, []);

  // 处理章节编辑保存
  const handleChapterSave = useCallback(async (updatedData: Partial<Chapter>) => {
    if (!selectedChapter?.id) {
      return;
    }
    try {
      const controller = getAbortController('saveChapter');
      const res = await fetchWithTimeout(`/api/course-chapters/${selectedChapter.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...updatedData, chapter_name: updatedData.title }),
        signal: controller.signal
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ message: json.error || '保存失败', type: 'error' });
        return;
      }
      // 确保转码状态和任务ID被正确保存
      // 如果服务器返回的数据中没有转码状态信息，使用客户端提供的数据
      const serverData = json.chapter || {};
      const saved = {
        ...serverData,
        // 保留客户端提供的转码状态和任务ID
        ...(updatedData.transcoding_status !== undefined && {
          transcoding_status: updatedData.transcoding_status
        }),
        ...(updatedData.transcoding_task_id && {
          transcoding_task_id: updatedData.transcoding_task_id
        })
      };
      setChapters(prevChapters => {
        return prevChapters.map(chapter => {
          if (chapter.id === selectedChapter?.id) {
            const updatedChapter = { ...chapter, ...saved };
            // 如果转码状态是PROCESSING，启动轮询检查转码状态
            if (updatedChapter.transcoding_status === 'PROCESSING') {
              startPolling();
            }
            return updatedChapter;
          }
          return chapter;
        });
      });
      // 清除当前课程的缓存，确保下次加载最新数据
      if (activeTab) {
        handleCourseUpdated(activeTab);
      }
      setIsEditModalOpen(false);
      setSelectedChapter(null);
      setToast({ message: '章节保存成功', type: 'success' });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.log('保存章节请求已取消');
      } else {
        setToast({ message: '保存失败', type: 'error' });
      }
    }
  }, [selectedChapter, activeTab, handleCourseUpdated]);

  // 处理章节编辑关闭
  const handleChapterClose = useCallback(() => {
    setIsEditModalOpen(false);
    setSelectedChapter(null);
  }, []);

  // 处理删除操作
  const handleDelete = useCallback(async (chapterId: string) => {
    if (confirm('确定要删除该章节吗？')) {
      setIsDeletingChapter(true);
      setError(null);

      try {
        // 1. 查找要删除的章节，获取其分类ID
        const chapterToDelete = chapters.find(ch => ch.id === chapterId);
        if (!chapterToDelete) {
          setToast({ message: '章节不存在', type: 'error' });
          return;
        }

        const categoryId = chapterToDelete.category_id;

        // 2. 调用API删除章节
        const controller = getAbortController('deleteChapter');
        const response = await fetchWithTimeout(`/api/course-chapters?id=${chapterId}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json'
          },
          signal: controller.signal
        });

        if (response.ok) {
          // 3. 删除成功，本地更新状态
          // 获取该分类下所有剩余的章节
          const remainingChapters = chapters.filter(ch => ch.id !== chapterId && ch.category_id === categoryId);

          // 本地更新章节列表，移除已删除的章节
          const updatedChapters = chapters.filter(ch => ch.id !== chapterId);

          // 如果该分类下还有其他章节，重新计算它们的编号
          if (remainingChapters.length > 0) {
            // 按原chapter_number排序
            remainingChapters.sort((a, b) => (a.chapter_number || 0) - (b.chapter_number || 0));

            // 调用API更新这些章节的编号（使用Promise.all并行处理）
            try {
              const updatePromises = remainingChapters.map((chapter, index) => {
                const newChapterNumber = index + 1;
                const updateController = getAbortController(`updateChapterNumber_${chapter.id}`);
                return fetchWithTimeout(`/api/course-chapters/${chapter.id}`, {
                  method: 'PATCH',
                  headers: {
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({ chapter_number: newChapterNumber }),
                  signal: updateController.signal
                });
              });

              await Promise.all(updatePromises);

              // 本地更新章节编号
              const chaptersWithUpdatedNumbers = updatedChapters.map(ch => {
                if (ch.category_id === categoryId) {
                  const index = remainingChapters.findIndex(c => c.id === ch.id);
                  if (index !== -1) {
                    return { ...ch, chapter_number: index + 1 };
                  }
                }
                return ch;
              });

              // 更新本地状态
              setChapters(chaptersWithUpdatedNumbers);
            } catch (updateError) {
              if (updateError instanceof DOMException && updateError.name === 'AbortError') {
                console.log('章节编号更新请求已取消');
              } else {
                console.error('更新章节编号失败:', updateError);
                setToast({ message: '删除成功，但更新章节编号失败', type: 'error' });
              }
              // 即使更新编号失败，也要删除章节
              setChapters(updatedChapters);
            }
          } else {
            // 没有剩余章节，直接更新本地状态
            setChapters(updatedChapters);
          }

          setToast({ message: '章节删除成功', type: 'success' });
        } else {
          // 尝试解析响应数据，如果失败则使用默认错误信息
          let errorMessage = '未知错误';
          try {
            const data = await response.json();
            errorMessage = data.error || '删除失败';
          } catch (jsonError) {
            // 如果JSON解析失败，使用状态文本作为错误信息
            errorMessage = response.statusText || '删除失败';
          }
          setToast({ message: `删除失败: ${errorMessage}`, type: 'error' });
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          console.log('删除章节请求已取消');
        } else {
          console.error('删除章节失败:', error);
          setToast({ message: '删除失败，请稍后重试', type: 'error' });
        }
      } finally {
        setIsDeletingChapter(false);
      }
    }
  }, [chapters]);

  // 章节分类拖拽开始事件处理
  const handleCategoryDragStart = (e: React.DragEvent, category: ChapterCategory) => {
    setDraggedCategory(category);
    // 添加拖拽样式
    e.currentTarget.classList.add('opacity-50');
    // 设置拖拽数据
    e.dataTransfer.setData('application/json', JSON.stringify({ type: 'category', data: category }));
  };

  // 章节拖拽开始事件处理
  const handleChapterDragStart = (e: React.DragEvent, chapter: Chapter) => {
    setDraggedChapter(chapter);
    // 添加拖拽样式
    e.currentTarget.classList.add('opacity-50');
    // 设置拖拽数据
    e.dataTransfer.setData('application/json', JSON.stringify({ type: 'chapter', data: chapter }));
  };

  // 章节分类拖拽过程中事件处理
  const handleCategoryDragOver = (e: React.DragEvent, category: ChapterCategory) => {
    e.preventDefault();
    setDragOverCategory(category);

    // 计算鼠标位置，确定是在分类上方还是下方
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const position = y < rect.height / 2 ? 'before' : 'after';
    setDragOverPosition(position);
  };

  // 章节拖拽过程中事件处理
  const handleChapterDragOver = (e: React.DragEvent, chapter: Chapter) => {
    e.preventDefault();
    setDragOverChapter(chapter);
  };

  // 章节分类拖拽进入事件处理
  const handleCategoryDragEnter = (e: React.DragEvent, category: ChapterCategory) => {
    e.preventDefault();
    setDragOverCategory(category);
    // 添加拖拽经过样式
    e.currentTarget.classList.add('bg-blue-50');
  };

  // 章节拖拽进入事件处理
  const handleChapterDragEnter = (e: React.DragEvent, chapter: Chapter) => {
    e.preventDefault();
    setDragOverChapter(chapter);
    // 添加拖拽经过样式
    e.currentTarget.classList.add('bg-blue-50');
  };

  // 章节分类拖拽离开事件处理
  const handleCategoryDragLeave = (e: React.DragEvent, category: ChapterCategory) => {
    e.preventDefault();
    // 移除拖拽经过样式
    e.currentTarget.classList.remove('bg-blue-50');
    if (dragOverCategory?.id === category.id) {
      setDragOverCategory(null);
      setDragOverPosition(null);
    }
  };

  // 章节拖拽离开事件处理
  const handleChapterDragLeave = (e: React.DragEvent, chapter: Chapter) => {
    e.preventDefault();
    // 移除拖拽经过样式
    e.currentTarget.classList.remove('bg-blue-50');
    if (dragOverChapter?.id === chapter.id) {
      setDragOverChapter(null);
    }
  };

  // 拖拽结束事件处理
  const handleDragEnd = (e: React.DragEvent) => {
    setDraggedChapter(null);
    setDraggedCategory(null);
    setDragOverChapter(null);
    setDragOverCategory(null);
    setDragOverPosition(null);
    // 移除拖拽样式
    e.currentTarget.classList.remove('opacity-50', 'bg-blue-50');
  };

  // 章节分类拖拽放置事件处理
  const handleCategoryDrop = async (e: React.DragEvent, targetCategory: ChapterCategory) => {
    e.preventDefault();

    // 移除拖拽经过样式
    e.currentTarget.classList.remove('bg-blue-50');

    setIsReordering(true);
    setError(null);

    // 保存当前状态，用于API调用失败时回滚
    const originalChapters = [...chapters];
    const originalCategories = chapterCategories.map((category) => ({ ...category }));

    // 检查是否是拖拽章节到章节分类
    if (draggedChapter) {
      // 只有未分类的章节才能拖拽到章节分类
      if (draggedChapter.category_id && draggedChapter.category_id !== '') {
        setToast({ message: '只能将未分类的章节拖拽到章节分类', type: 'error' });
        setIsReordering(false);
        return;
      }

      // 更新本地章节列表
      const updatedChapters = [...chapters];
      const draggedIndex = updatedChapters.findIndex(ch => ch.id === draggedChapter.id);

      if (draggedIndex === -1) {
        setToast({ message: '未找到要拖拽的章节', type: 'error' });
        setIsReordering(false);
        return;
      }

      // 更新章节的分类ID和章节分类名称
      updatedChapters[draggedIndex] = {
        ...updatedChapters[draggedIndex],
        category_id: targetCategory.id,
        chapters_category: targetCategory.chapters_category
      };

      // 获取该分类下的所有章节，包括刚添加的
      const categoryChapters = updatedChapters.filter(ch => ch.category_id === targetCategory.id);

      // 重新计算该分类下的所有章节编号
      categoryChapters.forEach((ch, index) => {
        const chIndex = updatedChapters.findIndex(c => c.id === ch.id);
        if (chIndex !== -1) {
          updatedChapters[chIndex] = { ...ch, chapter_number: index + 1 };
        }
      });

      // 更新状态（乐观更新）
      setChapters(updatedChapters);
      if (activeTab) {
        setChapterCache(prev => ({
          ...prev,
          [activeTab]: { chapters: updatedChapters, categories: chapterCategories }
        }));
      }

      // 调用API更新章节分类和章节编号
      try {
        console.log('开始更新章节分类和编号，章节ID:', draggedChapter.id, '目标分类ID:', targetCategory.id);

        // 更新被拖拽的章节
        const controller = getAbortController('updateChapterCategory');
        const response = await fetchWithTimeout(`/api/course-chapters/${draggedChapter.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category_id: targetCategory.id,
            chapters_category: targetCategory.chapters_category,
            chapter_number: updatedChapters[draggedIndex].chapter_number
          }),
          signal: controller.signal
        });

        // 检查响应状态
        if (!response.ok) {
          console.error('更新章节分类失败，响应状态:', response.status);
          const errorData = await response.json().catch(() => ({
            error: 'API调用失败，状态码: ' + response.status
          }));
          console.error('更新章节分类失败，错误详情:', errorData);
          throw new Error(errorData.error || '更新章节分类失败');
        }

        console.log('章节分类更新成功，章节ID:', draggedChapter.id);

        // 更新该分类下的所有其他章节编号（使用Promise.all并行处理）
        const updatePromises = categoryChapters
          .filter(ch => ch.id !== draggedChapter.id)
          .map((ch) => {
            console.log('准备更新章节编号，章节ID:', ch.id, '新编号:', ch.chapter_number);

            const updateController = getAbortController(`updateChapterNumber_${ch.id}`);
            return fetchWithTimeout(`/api/course-chapters/${ch.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chapter_number: ch.chapter_number }),
              signal: updateController.signal
            });
          });

        // 等待所有API调用完成
        const responses = await Promise.all(updatePromises);

        // 检查所有响应是否成功
        const failedResponses = responses.filter(res => !res.ok);
        if (failedResponses.length > 0) {
          // 获取第一个失败响应的详细信息
          const errorResponse = failedResponses[0];
          console.error('更新章节编号失败，失败响应状态:', errorResponse.status);

          const errorData = await errorResponse.json().catch(() => ({
            error: 'API调用失败，状态码: ' + errorResponse.status
          }));
          console.error('更新章节编号失败，错误详情:', errorData);

          throw new Error(errorData.error || '更新章节编号失败');
        }

        console.log('所有章节编号更新成功，分类ID:', targetCategory.id);
        setToast({ message: '章节分类更新成功', type: 'success' });
      } catch (error) {
        console.error('更新章节分类和编号失败:', error);
        // API调用失败，回滚到原始状态
        setChapters(originalChapters);
        if (activeTab) {
          setChapterCache(prev => ({
            ...prev,
            [activeTab]: { chapters: originalChapters, categories: chapterCategories }
          }));
        }
        setToast({
          message: `更新章节分类失败: ${error instanceof Error ? error.message : '未知错误'}`,
          type: 'error'
        });
      } finally {
        setIsReordering(false);
        console.log('章节分类更新流程结束');
      }

      return;
    }

    // 如果是拖拽章节分类
    if (!draggedCategory || draggedCategory.id === targetCategory.id) {
      setIsReordering(false);
      return;
    }

    // 更新本地章节分类列表
    const updatedCategories = chapterCategories.map((category) => ({ ...category }));
    const draggedIndex = updatedCategories.findIndex(cat => cat.id === draggedCategory.id);
    const targetIndex = updatedCategories.findIndex(cat => cat.id === targetCategory.id);

    if (draggedIndex === -1 || targetIndex === -1) {
      setIsReordering(false);
      return;
    }

    // 移除拖拽的分类
    const [removed] = updatedCategories.splice(draggedIndex, 1);

    // 根据拖拽位置插入到目标位置
    const insertIndex = dragOverPosition === 'before' ? targetIndex : targetIndex + 1;
    updatedCategories.splice(insertIndex, 0, removed);

    // 重新计算章节分类排序值（不可变更新，避免污染原始快照）
    const sortedCategories = updatedCategories.map((cat, index) => ({
      ...cat,
      chapters_sort: index + 1,
    }));

    // 更新状态（乐观更新）
    setChapterCategories(sortedCategories);
    if (activeTab) {
      setChapterCache(prev => ({
        ...prev,
        [activeTab]: { chapters, categories: sortedCategories }
      }));
    }

    // 调用API更新章节分类排序
    try {
      console.log('开始更新章节分类排序，共需更新', sortedCategories.length, '个分类');
      console.log('API URL:', `/api/courses/${activeTab}/chapters_category`);

      const originalCategoryMap = new Map(originalCategories.map((cat) => [cat.id, cat]));
      const categoriesToUpdate = sortedCategories.filter((cat) => {
        const original = originalCategoryMap.get(cat.id);
        return !original || (original.chapters_sort || 0) !== (cat.chapters_sort || 0);
      });

      if (categoriesToUpdate.length === 0) {
        setIsReordering(false);
        return;
      }

      // 批量更新章节分类排序（使用Promise.all并行处理）
      const updatePromises = categoriesToUpdate.map((cat, index) => {
        console.log(`准备更新分类 ${index + 1}/${categoriesToUpdate.length}，分类ID:`, cat.id, '新排序值:', cat.chapters_sort);

        const updateData = {
          id: cat.id,
          chapters_sort: cat.chapters_sort
        };

        console.log(`API请求体:`, JSON.stringify(updateData));

        const controller = getAbortController(`updateCategorySort_${cat.id}`);
        return fetchWithTimeout(`/api/courses/${activeTab}/chapters_category`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updateData),
          signal: controller.signal
        })
          .then(async (response) => {
            console.log(`分类 ${cat.id} 更新响应状态:`, response.status);
            console.log(`分类 ${cat.id} 更新响应状态文本:`, response.statusText);

            try {
              const responseData = await response.json();
              console.log(`分类 ${cat.id} 更新响应数据:`, JSON.stringify(responseData));

              // 检查响应中的success字段
              if (responseData.success === false) {
                throw new Error(responseData.error || `分类 ${cat.id} 更新失败`);
              }
            } catch (jsonError) {
              console.error(`分类 ${cat.id} 解析响应失败:`, jsonError);
              // 如果解析失败，仍然返回响应对象，让后续的响应状态检查处理
            }

            return response;
          });
      });

      // 等待所有API调用完成
      const responses = await Promise.all(updatePromises);

      // 检查所有响应是否成功
      const failedResponses = responses.filter(res => !res.ok);
      if (failedResponses.length > 0) {
        // 获取第一个失败响应的详细信息
        const errorResponse = failedResponses[0];
        console.error('章节分类排序更新失败，失败响应状态:', errorResponse.status);

        try {
          const errorData = await errorResponse.json();
          console.error('章节分类排序更新失败，错误详情:', JSON.stringify(errorData));
          throw new Error(errorData.error || `更新失败，状态码: ${errorResponse.status}`);
        } catch (jsonError) {
          console.error('章节分类排序更新失败，解析错误响应失败:', jsonError);
          throw new Error(`更新失败，状态码: ${errorResponse.status}`);
        }
      }

      console.log('所有章节分类排序更新成功');
      setToast({ message: '章节分类排序更新成功', type: 'success' });
    } catch (error) {
      console.error('更新章节分类排序失败:', error);
      // API调用失败，回滚到原始状态
      setChapterCategories(originalCategories);
      if (activeTab) {
        setChapterCache(prev => ({
          ...prev,
          [activeTab]: { chapters, categories: originalCategories }
        }));
      }
      setToast({
        message: `更新章节分类排序失败: ${error instanceof Error ? error.message : '未知错误'}`,
        type: 'error'
      });
    } finally {
      setIsReordering(false);
      console.log('章节分类排序更新流程结束');
    }
  };

  // 章节拖拽放置事件处理
  const handleChapterDrop = async (e: React.DragEvent, targetChapter: Chapter) => {
    e.preventDefault();

    // 移除拖拽经过样式
    e.currentTarget.classList.remove('bg-blue-50');

    if (!draggedChapter || draggedChapter.id === targetChapter.id) {
      return;
    }

    setIsReordering(true);
    setError(null);

    // 保存当前状态，用于API调用失败时回滚
    const originalChapters = [...chapters];

    // 检查是否是从未分类拖拽到有分类的情况
    const isFromUncategorized = !draggedChapter.category_id || draggedChapter.category_id === '';
    const isToCategorized = targetChapter.category_id && targetChapter.category_id !== '';

    // 如果是从有分类拖拽到不同分类，不允许拖拽
    if (!isFromUncategorized && draggedChapter.category_id !== targetChapter.category_id) {
      setToast({ message: '只能在同一章节分类内拖拽视频', type: 'error' });
      setIsReordering(false);
      return;
    }

    // 更新本地章节列表
    const updatedChapters = [...chapters];
    const draggedIndex = updatedChapters.findIndex(ch => ch.id === draggedChapter.id);
    const targetIndex = updatedChapters.findIndex(ch => ch.id === targetChapter.id);

    if (draggedIndex === -1 || targetIndex === -1) {
      setIsReordering(false);
      return;
    }

    // 移除拖拽的章节
    const [removed] = updatedChapters.splice(draggedIndex, 1);

    // 如果是从未分类拖拽到有分类，更新章节的分类ID
    const updatedChapter = isFromUncategorized && isToCategorized
      ? { ...removed, category_id: targetChapter.category_id, chapters_category: targetChapter.chapters_category }
      : removed;

    // 插入到目标位置
    updatedChapters.splice(targetIndex, 0, updatedChapter);

    // 重新计算同一分类内的章节编号
    const targetCategoryId = targetChapter.category_id;
    const categoryChapters = updatedChapters.filter(ch => ch.category_id === targetCategoryId);

    categoryChapters.forEach((ch, index) => {
      const chIndex = updatedChapters.findIndex(c => c.id === ch.id);
      if (chIndex !== -1) {
        updatedChapters[chIndex] = { ...ch, chapter_number: index + 1 };
      }
    });

    // 更新状态（乐观更新）
    setChapters(updatedChapters);
    if (activeTab) {
      setChapterCache(prev => ({
        ...prev,
        [activeTab]: { chapters: updatedChapters, categories: chapterCategories }
      }));
    }

    // 调用API更新章节
    try {
      console.log('开始更新章节排序，共需更新', categoryChapters.length, '个章节');

      // 无论是否是从未分类拖拽到有分类，都更新同分类下章节的编号（使用Promise.all并行处理）
      const updatePromises = categoryChapters.map((ch, index) => {
        // 从updatedChapters中获取更新后的章节对象，确保使用正确的chapter_number
        const updatedChapterObj = updatedChapters.find(c => c.id === ch.id);
        const newChapterNumber = updatedChapterObj ? updatedChapterObj.chapter_number : index + 1;

        console.log(`准备更新章节 ${index + 1}/${categoryChapters.length}，章节ID:`, ch.id, '新编号:', newChapterNumber);

        const updateData = {
          ...(isFromUncategorized && isToCategorized && ch.id === updatedChapter.id ? {
            category_id: targetChapter.category_id,
            chapters_category: targetChapter.chapters_category
          } : {}),
          chapter_number: newChapterNumber
        };

        console.log(`章节 ${ch.id} 更新请求体:`, JSON.stringify(updateData));

        const controller = getAbortController(`updateChapterOrder_${ch.id}`);
        return fetchWithTimeout(`/api/course-chapters/${ch.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updateData),
          signal: controller.signal
        })
          .then(async (response) => {
            console.log(`章节 ${ch.id} 更新响应状态:`, response.status);
            console.log(`章节 ${ch.id} 更新响应状态文本:`, response.statusText);

            try {
              const responseData = await response.json();
              console.log(`章节 ${ch.id} 更新响应数据:`, JSON.stringify(responseData));

              // 检查响应中的error字段
              if (responseData.error) {
                throw new Error(responseData.error || `章节 ${ch.id} 更新失败`);
              }
            } catch (jsonError) {
              console.error(`章节 ${ch.id} 解析响应失败:`, jsonError);
            }

            return response;
          });
      });

      // 等待所有API调用完成
      const responses = await Promise.all(updatePromises);

      // 检查所有响应是否成功
      const failedResponses = responses.filter(res => !res.ok);
      if (failedResponses.length > 0) {
        // 获取第一个失败响应的详细信息
        const errorResponse = failedResponses[0];
        console.error('更新章节排序失败，失败响应状态:', errorResponse.status);

        try {
          const errorData = await errorResponse.json();
          console.error('更新章节排序失败，错误详情:', JSON.stringify(errorData));
          throw new Error(errorData.error || `更新失败，状态码: ${errorResponse.status}`);
        } catch (jsonError) {
          console.error('更新章节排序失败，解析错误响应失败:', jsonError);
          throw new Error(`更新失败，状态码: ${errorResponse.status}`);
        }
      }

      console.log('所有章节排序更新成功');
      setToast({ message: '章节排序更新成功', type: 'success' });
    } catch (error) {
      console.error('更新章节排序失败:', error);
      // API调用失败，回滚到原始状态
      setChapters(originalChapters);
      if (activeTab) {
        setChapterCache(prev => ({
          ...prev,
          [activeTab]: { chapters: originalChapters, categories: chapterCategories }
        }));
      }
      setToast({
        message: `更新章节排序失败: ${error instanceof Error ? error.message : '未知错误'}`,
        type: 'error'
      });
    } finally {
      setIsReordering(false);
      console.log('章节排序更新流程结束');
    }
  };

  // 处理添加专题
  const handleAddTopic = () => {
    if (!isAuthenticated || !userId) {
      router.push('/login');
      return;
    }
    setIsEditMode(false);
    setSelectedCourse(null);
    setIsModalOpen(true);
  };

  // 处理修改按钮点击
  const handleEditTopic = () => {
    // 检查用户是否登录
    if (!isAuthenticated || !userId) {
      router.push('/login');
      return;
    }

    // 获取当前选中的课程（当前激活的tab对应的课程）
    const courseForEdit = courses.find(course => course.course_id === activeTab);

    if (!courseForEdit) {
      setToast({ message: '请先选择一个课程', type: 'error' });
      return;
    }

    // 使用现有的CourseCreateModal组件来编辑课程信息
    setIsEditMode(true);
    setSelectedCourse(courseForEdit);
    setIsModalOpen(true);
  }

  // 处理关闭弹窗
  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  // 处理课程创建成功
  const handleCourseCreated = (newCourseId: string) => {
    console.log('专题创建成功，ID:', newCourseId);
    setIsModalOpen(false);
    // 重新加载课程列表
    const fetchCourses = async () => {
      try {
        setCoursesLoading(true);
        const controller = getAbortController('fetchCourses');
        const response = await fetchWithTimeout('/api/courses', {
          signal: controller.signal,
          cache: 'no-store'
        });
        if (response.ok) {
          const data = await response.json();
          const mine = data.filter((c: Course) => c.owner_id === userId)
          applyCourseList(mine, newCourseId);
          setChapters([]);
          setChapterCategories([]);
          setExpandedCategories({});
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          console.log('获取课程列表请求已取消');
        } else {
          console.error('获取课程列表失败:', error);
          setToast({ message: '获取课程列表失败，请稍后重试', type: 'error' });
        }
      } finally {
        setCoursesLoading(false);
      }
    };

    fetchCourses();
  };

  // 处理添加视频
  const handleAddVideo = () => {
    if (!isAuthenticated || !userId) {
      router.push('/login');
      return;
    }

    if (!currentCourse) {
      setToast({ message: '请先选择一个课程', type: 'error' });
      return;
    }

    setIsVideoModalOpen(true);
  };

  // 处理视频上传成功
  const handleVideoUploadSuccess = (data: any) => {
    console.log('视频上传成功:', data);
    setIsVideoModalOpen(false);

    // 如果返回了完整的章节数据，直接更新本地状态
    if (data.chapter && typeof data.chapter === 'object') {
      // 确保新上传的视频章节正确设置转码状态
      const newChapter = {
        ...data.chapter,
        // 如果返回数据中已有转码状态，则使用该状态，否则默认设置为PROCESSING
        transcoding_status: data.chapter.transcoding_status || 'PROCESSING',
        // 优先使用返回数据中的转码任务ID，否则使用data.transcoding_task_id
        transcoding_task_id: data.chapter.transcoding_task_id || data.transcoding_task_id || ''
      };

      // 本地更新章节数据，添加新上传的视频
      setChapters(prev => [...prev, newChapter]);
      setToast({ message: '视频上传成功', type: 'success' });

      // 启动轮询，检查转码状态
      startPolling();
    } else if (activeTab) {
      // 否则重新加载章节数据（作为降级方案）
      loadChaptersByCourseId(activeTab);
    }
  };

  // 处理关闭视频上传弹窗
  const handleCloseVideoModal = () => {
    setIsVideoModalOpen(false);
  };

  // 获取用户信息 - 页面加载时总是获取最新数据
  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        // 添加时间戳参数防止缓存
        const response = await fetch('/api/auth/me', { cache: 'no-store' });
        if (response.ok) {
          const user = await response.json();

          // 同时检查两种命名方式，确保正确获取头像URL
          const avatarUrl = user.avatarUrl || user.avatar_url;

          setUserInfo({
            nickname: user.nickname || user.username,
            avatarUrl: avatarUrl
          });

          // 设置用户ID
          setUserId(user.userId || '');
          setIsAuthenticated(true);
        } else {
          // 请求失败，用户未登录
          router.push('/login');
        }
      } catch (error) {
        console.error('获取用户信息失败', error);
        // 发生错误，跳转到登录页
        router.push('/login');
      }
    };

    // 立即获取用户信息
    fetchUserInfo();
  }, [router]);

  // 页面重新获得焦点时再次检查登录状态
  useEffect(() => {
    const handleFocus = async () => {
      try {
        const response = await fetch('/api/auth/me', { cache: 'no-store' });
        if (response.ok) {
          const userData = await response.json();
          if (userData && userData.userId) {
            setUserId(userData.userId);
            setIsAuthenticated(true);
            // 更新用户信息
            const avatarUrl = userData.avatarUrl || userData.avatar_url;
            if (avatarUrl !== userInfo.avatarUrl) {
              setUserInfo(prev => ({
                ...prev,
                avatarUrl,
                nickname: userData.nickname || userData.username
              }));
            }
          } else {
            // 用户未登录，跳转到登录页
            router.push('/login');
          }
        } else {
          // 请求失败，用户未登录
          router.push('/login');
        }
      } catch (error) {
        console.error('重新检查登录状态失败:', error);
        // 发生错误，跳转到登录页
        router.push('/login');
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [router, userInfo.avatarUrl]);

  // 自动关闭Toast通知
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [toast]);

  // 关闭Toast通知
  const handleCloseToast = () => {
    setToast(null);
  };

  // 管理AbortController实例的函数
  const getAbortController = (operationKey: string) => {
    const controllers = abortControllersRef.current;
    // 取消之前的请求
    if (controllers[operationKey]) {
      controllers[operationKey].abort();
    }

    // 创建新的AbortController实例
    const controller = new AbortController();

    // 更新AbortController实例（ref不会触发额外重渲染）
    controllers[operationKey] = controller;

    return controller;
  };

  // 带超时的fetch函数
  const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeout = 10000) => {
    // 创建超时控制器
    const timeoutController = new AbortController();
    let didTimeout = false;
    const timeoutId = setTimeout(() => {
      didTimeout = true;
      timeoutController.abort();
    }, timeout);

    // 合并信号
    const signal = options.signal;
    let combinedAbortController: AbortController | null = null;
    let originalAbortHandler: (() => void) | undefined;

    if (signal) {
      // 如果提供了信号，创建一个新的控制器来合并两个信号
      combinedAbortController = new AbortController();

      // 当原始信号中止时，中止组合信号
      originalAbortHandler = () => combinedAbortController?.abort();
      signal.addEventListener('abort', originalAbortHandler);

      // 当超时信号中止时，中止组合信号
      timeoutController.signal.addEventListener('abort', () => {
        combinedAbortController?.abort();
        if (originalAbortHandler) {
          signal.removeEventListener('abort', originalAbortHandler);
        }
      });
    }

    try {
      const response = await fetch(url, {
        ...options,
        signal: combinedAbortController?.signal || timeoutController.signal
      });

      clearTimeout(timeoutId);

      if (combinedAbortController && originalAbortHandler) {
        // 清理事件监听器
        signal?.removeEventListener('abort', originalAbortHandler);
      }

      if (!response.ok) {
        // 尝试解析错误响应
        let errorMessage = `HTTP错误! 状态: ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch (e) {
          // 如果无法解析JSON，使用状态文本
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return response;
    } catch (error) {
      clearTimeout(timeoutId);

      if (combinedAbortController && originalAbortHandler) {
        // 清理事件监听器
        signal?.removeEventListener('abort', originalAbortHandler);
      }

      if (error instanceof DOMException && error.name === 'AbortError') {
        // 超时与主动取消分开处理：主动取消需保留AbortError给上层识别
        if (didTimeout) {
          throw new Error('请求超时');
        }
        throw error;
      }

      throw error;
    }
  };

  // 局部更新单个章节数据
  const updateChapterLocally = useCallback((chapterId: string, updates: Partial<Chapter>) => {
    setChapters(prevChapters => {
      return prevChapters.map(chapter => {
        if (chapter.id === chapterId) {
          return { ...chapter, ...updates };
        }
        return chapter;
      });
    });
  }, []);

  // 检查转码状态
  const checkTranscodingStatus = useCallback(async () => {
    console.log('执行轮询检查转码状态...');

    // 查找所有状态为PROCESSING的章节，只要transcoding_status为PROCESSING就需要检查
    const processingChaptersList = chapters.filter(chapter =>
      chapter.transcoding_status === 'PROCESSING'
    );

    console.log(`发现 ${processingChaptersList.length} 个正在转码的章节`);

    if (processingChaptersList.length === 0) {
      // 没有正在转码的章节，停止轮询
      console.log('没有正在转码的章节，停止轮询');
      setPollingInterval(prev => {
        if (prev) {
          clearInterval(prev);
        }
        return null;
      });
      return;
    }

    // 更新processingChapters状态
    setProcessingChapters(processingChaptersList.map(chapter => chapter.id));

    // 遍历所有正在转码的章节，检查转码状态
    for (const chapter of processingChaptersList) {
      try {
        console.log(`检查章节 ${chapter.id} 的转码状态，主动查询腾讯云并回写数据库`);

        const response = await fetch(`/api/tencent/query-transcoding-status?chapterId=${chapter.id}`);
        const data = await response.json();

        console.log(`转码状态API返回结果:`, data);

        if (response.ok && data.success && data.data) {
          // 准备更新字段
          const updates: Partial<Chapter> = {
            transcoding_status: data.data.transcoding_status,
            transcoding_task_id: data.data.transcoding_task_id,
            video_url: data.data.video_url,
            transcoding_error: data.data.transcoding_error
          };

          // 局部刷新章节
          updateChapterLocally(chapter.id, updates);
          console.log(`更新章节 ${chapter.id} 的转码状态为 ${data.data.transcoding_status}`);
        } else {
          console.warn(`章节 ${chapter.id} 转码状态查询失败:`, data?.error || response.status);
        }
      } catch (error) {
        console.error(`检查章节 ${chapter.id} 转码状态失败:`, error);
        // 发生错误时继续检查其他章节
      }
    }
  }, [chapters, updateChapterLocally]); // 移除pollingInterval依赖，避免闭包问题

  // 启动轮询
  const startPolling = useCallback(() => {
    console.log('尝试启动轮询，当前pollingInterval:', pollingInterval);

    if (!pollingInterval) {
      // 立即检查一次转码状态
      checkTranscodingStatus();
      // 设置30秒轮询
      const interval = setInterval(checkTranscodingStatus, 30000);
      setPollingInterval(interval);
      console.log('轮询已启动，间隔30秒');
    } else {
      console.log('轮询已在运行中，无需重复启动');
    }
  }, [checkTranscodingStatus, pollingInterval]); // 添加pollingInterval依赖，确保获取最新值

  // 停止轮询
  const stopPolling = useCallback(() => {
    if (pollingInterval) {
      clearInterval(pollingInterval);
      setPollingInterval(null);
    }
  }, [pollingInterval]);

  // 章节列表变化时，检查是否需要启动轮询
  useEffect(() => {
    // 检查是否有转码中的章节，只要transcoding_status为PROCESSING就需要轮询
    const hasProcessingChapters = chapters.some(chapter =>
      chapter.transcoding_status === 'PROCESSING'
    );

    if (hasProcessingChapters && !pollingInterval) {
      console.log('发现转码中的章节，启动轮询');
      startPolling();
    } else if (!hasProcessingChapters && pollingInterval) {
      console.log('没有转码中的章节，停止轮询');
      stopPolling();
    }
  }, [chapters, pollingInterval, startPolling, stopPolling]);

  // 组件卸载时停止轮询
  useEffect(() => {
    return () => {
      if (pollingInterval) {
        clearInterval(pollingInterval);
      }
    };
  }, [pollingInterval]);

  // 处理退出登录
  const handleLogout = async () => {
    if (confirm('确定要退出登录吗？')) {
      try {
        // 调用退出登录API，不使用await，让浏览器处理重定向
        window.location.href = '/api/auth/logout';
      } catch (error) {
        console.error('退出登录失败', error);
      }
    }
  };

  return (
    <div>
      {/* 新增章节模态框 */}
      {showNewChapterModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={closeModal}
          onKeyDown={handleModalKeyDown}
          tabIndex={0}
        >
          <div
            className="bg-slate-800 text-white rounded-lg p-6 w-full max-w-md shadow-lg"
            onClick={(e) => e.stopPropagation()} // 防止点击模态框内容关闭模态框
          >
            <h3 className="text-xl font-semibold mb-4 text-white">新增章节</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-300 mb-1">章节名称 <span className="text-red-400">*</span></label>
              <input
                type="text"
                className={`w-full px-3 py-2 rounded-md focus:outline-none focus:ring-2 text-white placeholder:text-slate-400 ${nameError ? 'border-red-600 focus:ring-red-500 bg-red-900/30' : 'border-slate-600 focus:ring-blue-500 bg-slate-700'}`}
                value={newChapterName}
                onChange={handleNameChange}
                placeholder="请输入章节名称"
                maxLength={50}
                autoFocus
              />
              {nameError && <p className="mt-1 text-sm text-red-400">{nameError}</p>}
              <p className="text-xs text-slate-400 mt-1">{newChapterName.length}/50</p>
            </div>

            <div className="flex justify-end space-x-3">
              <button
                className="px-4 py-2 border border-slate-600 rounded-md text-slate-300 hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={closeModal}
                disabled={loadingModal}
              >
                取消
              </button>
              <button
                className={`px-4 py-2 rounded-md text-white transition-colors ${newChapterName.trim() && !nameError ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500' : 'bg-blue-300 cursor-not-allowed'}`}
                onClick={handleAddNewChapter}
                disabled={loadingModal || !newChapterName.trim() || !!nameError}
              >
                {loadingModal ? (
                  <span className="flex items-center">
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    添加中...
                  </span>
                ) : '添加章节'}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* 主要内容区域 */}
      <div className="container mx-auto">
        {/* 两栏布局：左侧课程列表，右侧内容 */}
        <div className="grid grid-cols-12 gap-4">
          {/* 左侧课程列表 - 挨着顶部 */}
          <div className="col-span-3 glass-panel shadow-border rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-white">我的课程</h3>
                <p className="text-[11px] text-white/40">拖拽课程可手动调整顺序</p>
              </div>
              <button
                className="px-2 py-1 text-xs text-white bg-blue-600/10 hover:bg-blue-600 rounded-md"
                onClick={handleAddTopic}
              >
                + 专栏
              </button>
            </div>
            {coursesLoading ? (
              <div className="text-sm text-white/60">加载课程中...</div>
            ) : courses.length > 0 ? (
              <ul className="space-y-2">
                {courses.map(course => (
                  <li
                    key={course.course_id}
                    className={`relative rounded-lg border p-3 transition-all duration-200 ${activeTab === course.course_id ? 'bg-blue-600/10 border-blue-500/50' : 'border-transparent hover:bg-white/5'} ${isCourseReordering ? 'cursor-wait' : 'cursor-pointer'}`}
                    onClick={() => handleTabChange(course.course_id)}
                    draggable={!isCourseReordering && courses.length > 1}
                    onDragStart={(e) => handleCourseDragStart(e, course)}
                    onDragOver={(e) => handleCourseDragOver(e, course)}
                    onDragLeave={() => handleCourseDragLeave(course.course_id)}
                    onDrop={(e) => handleCourseDrop(e, course)}
                    onDragEnd={handleCourseDragEnd}
                  >
                    {dragOverCourseId === course.course_id && dragOverCoursePosition === 'before' && (
                      <div className="absolute inset-x-2 top-0 h-0.5 rounded-full bg-blue-400" />
                    )}
                    {dragOverCourseId === course.course_id && dragOverCoursePosition === 'after' && (
                      <div className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-blue-400" />
                    )}
                    <div className="flex items-start gap-3">
                      <span className="pt-0.5 text-xs text-white/25 select-none">::</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-white font-medium">{course.title}</div>
                        {course.description && (
                          <p className="mt-1 text-xs text-white/60 line-clamp-2">{course.description}</p>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-sm text-white/60">暂无课程</div>
            )}
          </div>

          {/* 右侧内容区域 */}
          <div className="col-span-9 space-y-4">
            {/* 课程信息项 - 变窄右置 */}
            <section className="glass-panel shadow-border p-6 col-span-6 ml-auto">
              <div className="flex items-center space-x-6">
                {/* 课程封面 */}
                {currentCourse?.cover_image ? (
                  <img
                    src={currentCourse.cover_image}
                    alt={`${currentCourse.title} 封面`}
                    className="w-40 h-24 object-cover rounded-md"
                  />
                ) : (
                  <div className="w-40 h-24 bg-white/10 rounded-md flex items-center justify-center">
                    <span className="text-white/60 text-sm">暂无封面</span>
                  </div>
                )}

                {/* 课程标题和介绍 */}
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <h3 className="text-lg font-semibold text-white min-w-0 flex-1 truncate mr-4">{currentCourse?.title || '请选择课程'}</h3>
                    {currentCourse && (
                      <div className="bg-blue-600/10 rounded-md px-4 py-1.5 flex items-center gap-3 transition-colors flex-shrink-0">
                        {/* 上架状态开关 */}
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-sm text-white whitespace-nowrap">上架状态</span>
                          <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={!!currentCourse.onshow}
                              onChange={(e) => toggleCourseOnshow(currentCourse.course_id, e.target.checked)}
                            />
                            <div className="w-8 h-4 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-green-500"></div>
                          </label>
                        </div>
                        {/* 免费状态开关 */}
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-sm text-white whitespace-nowrap">免费</span>
                          <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={!!currentCourse.is_free}
                              onChange={(e) => toggleCourseIsFree(currentCourse.course_id, e.target.checked)}
                            />
                            <div className="w-8 h-4 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-amber-500"></div>
                          </label>
                        </div>
                        {/* 编辑按钮 */}
                        <button
                          className="text-white/80 hover:text-white transition-colors p-1 flex-shrink-0"
                          onClick={handleEditTopic}
                          title="编辑课程信息"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>
                  {currentCourse?.description && (
                    <p className="mt-1 text-sm text-white/80 line-clamp-2">{currentCourse.description}</p>
                  )}
                  {/* 小程序预览按钮 */}
                  {currentCourse && (
                    <div className="mt-4 flex justify-end">
                      <button
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/10 hover:bg-blue-600 text-white text-sm rounded-md transition-colors"
                        title="小程序预览"
                        onClick={() => setShowPreviewModal(true)}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                        </svg>
                        小程序预览
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 章节列表 */}
            <div className="glass-panel shadow-border rounded-lg">
              {/* 章节列表标题栏 */}
              <div className="flex justify-between items-center bg-white/2 px-6 py-3 border-b border-white/5">
                <h3 className="text-lg font-semibold text-white flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  章节列表
                </h3>
                <div className="flex space-x-3">
                  <button
                    onClick={() => {
                      console.log('点击了新增章节按钮，显示模态框');
                      setShowNewChapterModal(true);
                    }}
                    className="px-4 py-2 bg-blue-600/10 text-white font-medium rounded-lg shadow hover:bg-blue-600 transition-colors text-sm"
                    title="新增章节分类"
                  >
                    + 新增章节分类
                  </button>
                  <button
                    className="px-4 py-2 bg-green-600/10 text-white font-medium rounded-lg shadow hover:bg-green-600 transition-colors text-sm"
                    onClick={handleAddVideo}
                  >
                    +上传视频
                  </button>
                </div>
              </div>

              {/* 固定表头 */}
              <div className="bg-white/3 px-6 py-3 grid grid-cols-[minmax(150px,auto)_80px_1fr_1fr_100px_auto] gap-2 text-left text-xs font-medium text-white uppercase tracking-wider border-b border-white/5 sticky top-0 z-10 w-full items-center">
                <div className="col-span-1">
                  课程章节
                </div>
                <div className="hidden md:block col-span-1">视频封面</div>
                <div className="col-span-1">视频标题</div>
                <div className="hidden md:block col-span-1">视频简介</div>
                <div className="hidden md:block col-span-1">转码状态</div>
                <div className="col-span-1">操作</div>
              </div>

              {/* 章节分类和章节列表 */}
              <div className="bg-transparent">
                {chaptersByCategory.length > 0 ? (
                  <div className="divide-y divide-white/5">
                    {chaptersByCategory.map((group) => (
                      <div key={group.category.id} className="relative">
                        {/* 章节分类标题栏 */}
                        <div
                          className={`px-6 py-4 border-l-4 ${group.category.id === 'uncategorized' ? 'border-white/20' : 'border-primary'} cursor-pointer transition-all duration-300 hover:bg-white/5 ${dragOverCategory?.id === group.category.id ? 'bg-primary/10' : ''}`}
                          draggable
                          onDragStart={(e) => handleCategoryDragStart(e, group.category)}
                          onDragOver={(e) => handleCategoryDragOver(e, group.category)}
                          onDragEnter={(e) => handleCategoryDragEnter(e, group.category)}
                          onDragLeave={(e) => handleCategoryDragLeave(e, group.category)}
                          onDrop={(e) => handleCategoryDrop(e, group.category)}
                          onDragEnd={handleDragEnd}
                        >
                          {/* 拖拽位置指示线 */}
                          {dragOverCategory?.id === group.category.id && dragOverPosition === 'before' && (
                            <div className="absolute top-0 left-0 right-0 h-1.5 bg-primary shadow-md"></div>
                          )}
                          {dragOverCategory?.id === group.category.id && dragOverPosition === 'after' && (
                            <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-primary shadow-md"></div>
                          )}

                          <div className="flex items-center space-x-4">
                            {/* 拖拽标识 */}
                            <div className="text-white/60 cursor-grab active:cursor-grabbing transition-transform duration-200 hover:scale-110">
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                              </svg>
                            </div>

                            {/* 展开/折叠按钮 */}
                            <button
                              onClick={() => toggleCategoryExpanded(group.category.id)}
                              className="text-white/60 hover:text-white transition-all duration-200 hover:scale-110"
                              title={expandedCategories[group.category.id] ? '折叠' : '展开'}
                            >
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className={`h-4 w-4 transition-all duration-300 ease-in-out ${expandedCategories[group.category.id] ? 'transform rotate-90 text-primary' : 'text-white/60'}`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                              </svg>
                            </button>

                            {/* 章节分类名称 */}
                            <div className="text-base font-semibold text-white flex-1">
                              {group.category.chapters_category}
                              <span className="ml-2 text-xs font-normal text-white/60 bg-white/10 px-2 py-0.5 rounded-full">
                                {group.chapters.length}个视频
                              </span>
                            </div>

                            {/* 操作按钮 */}
                            <div className="flex space-x-3">
                              <button
                                onClick={() => handleCategoryEdit(group.category.id, group.category.chapters_category)}
                                className="text-primary hover:text-primary/80 transition-all duration-200 hover:scale-110 text-sm"
                              >
                                修改
                              </button>
                              <button
                                onClick={() => handleCategoryDelete(group.category.id, group.chapters.length)}
                                className={`text-sm transition-all duration-200 hover:scale-110 ${group.chapters.length > 0 ? 'text-white/40 cursor-not-allowed' : 'text-red-400 hover:text-red-300'}`}
                                disabled={group.chapters.length > 0}
                              >
                                删除
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* 章节列表 - 带展开/折叠动画 */}
                        <div
                          className={`overflow-hidden transition-all duration-300 ease-in-out ${expandedCategories[group.category.id] ? 'max-h-[8000px] opacity-100' : 'max-h-0 opacity-0'}`}
                        >
                          <div className="border-l-2 border-white/5">
                            {group.chapters.map((chapter) => (
                              <div
                                key={chapter.id}
                                className={`py-3 px-6 grid grid-cols-[auto_1fr_auto_auto] md:grid-cols-[minmax(150px,auto)_80px_1fr_1fr_100px_auto] gap-2 items-center hover:bg-white/5 transition-all duration-200 cursor-move border-l-2 border-transparent ${dragOverChapter?.id === chapter.id ? 'bg-primary/10 border-primary/20' : ''}`}
                                draggable
                                onDragStart={(e) => handleChapterDragStart(e, chapter)}
                                onDragOver={(e) => handleChapterDragOver(e, chapter)}
                                onDragEnter={(e) => handleChapterDragEnter(e, chapter)}
                                onDragLeave={(e) => handleChapterDragLeave(e, chapter)}
                                onDrop={(e) => handleChapterDrop(e, chapter)}
                                onDragEnd={handleDragEnd}
                              >
                                {/* 拖拽标识和章节分类选择 */}
                                <div className="col-span-1">
                                  <div className="flex items-center space-x-1 sm:space-x-2">
                                    {/* 拖拽标识 */}
                                    <div className="text-white/60 cursor-grab active:cursor-grabbing transition-transform duration-200 hover:scale-110">
                                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 sm:h-5 w-4 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                                      </svg>
                                    </div>

                                    {/* 章节分类选择 */}
                                    <select
                                      className="text-sm sm:text-xs border border-slate-600 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 bg-slate-800 flex-1 w-full text-white shadow-sm hover:border-primary/30 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-slate-800 text-white appearance-none"
                                      value={chapter.chapters_category || chapter.chapter_group || ""}
                                      onChange={async (e) => {
                                        const selectedValue = e.target.value;

                                        // 空值不触发接口调用
                                        if (!selectedValue) {
                                          return;
                                        }

                                        try {
                                          setIsUpdatingCategory(true);
                                          setError(null);

                                          // 获取有效的课程ID：优先使用activeTab，如果为空则尝试从chapter对象获取
                                          const courseId = activeTab || (chapter as any).course_id;

                                          if (!courseId) {
                                            console.error('无法获取有效的课程ID');
                                            setToast({ message: '更新章节分类失败: 无法获取有效的课程ID', type: 'error' });
                                            return;
                                          }

                                          // 调用API更新章节分类（使用新的chapters/[chapterId]接口）
                                          const controller = getAbortController('updateChapterCategory');
                                          const response = await fetchWithTimeout(`/api/courses/${courseId}/chapters/${chapter.id}`, {
                                            method: 'POST',
                                            headers: {
                                              'Content-Type': 'application/json'
                                            },
                                            body: JSON.stringify({
                                              chapters_category: selectedValue
                                            }),
                                            signal: controller.signal
                                          });

                                          const data = await response.json();

                                          if (data.success) {
                                            // 本地更新章节分类数据，避免重新加载
                                            // 首先找到对应的category_id
                                            const targetCategory = chapterCategories.find(cat => cat.chapters_category === selectedValue);

                                            // 原章节分类ID
                                            const originalCategoryId = chapter.category_id;

                                            setChapters(prev => {
                                              // 1. 先更新当前章节的分类信息
                                              const updatedChapters = prev.map(ch =>
                                                ch.id === chapter.id
                                                  ? {
                                                    ...ch,
                                                    chapters_category: selectedValue,
                                                    category_id: targetCategory?.id || '', // 更新category_id字段
                                                  }
                                                  : ch
                                              );

                                              // 2. 更新原章节分类的序号（重新排序）
                                              const originalCategoryChapters = updatedChapters.filter(ch => ch.category_id === originalCategoryId);
                                              // 按原序号排序
                                              originalCategoryChapters.sort((a, b) => (a.chapter_number || 0) - (b.chapter_number || 0));
                                              // 重新分配序号
                                              const chaptersWithUpdatedOriginalNumbers = updatedChapters.map(ch => {
                                                const originalIndex = originalCategoryChapters.findIndex(c => c.id === ch.id);
                                                if (originalIndex !== -1) {
                                                  return { ...ch, chapter_number: originalIndex + 1 };
                                                }
                                                return ch;
                                              });

                                              // 3. 更新目标章节分类的序号（计算最大序号+1）
                                              const targetChapters = chaptersWithUpdatedOriginalNumbers.filter(ch => ch.category_id === targetCategory?.id);
                                              const maxChapterNumber = targetChapters.length > 0
                                                ? Math.max(...targetChapters.map(ch => ch.chapter_number || 0))
                                                : 0;
                                              const newChapterNumber = maxChapterNumber + 1;

                                              // 4. 设置当前章节的新序号
                                              const finalChapters = chaptersWithUpdatedOriginalNumbers.map(ch =>
                                                ch.id === chapter.id
                                                  ? { ...ch, chapter_number: newChapterNumber }
                                                  : ch
                                              );

                                              return finalChapters;
                                            });

                                            setToast({ message: '章节分类更新成功，视频序号已自动调整', type: 'success' });
                                          } else {
                                            console.error('更新章节分类失败:', data.error);
                                            setToast({ message: '更新章节分类失败: ' + (data.error || '未知错误'), type: 'error' });
                                          }
                                        } catch (error) {
                                          if (error instanceof DOMException && error.name === 'AbortError') {
                                            console.log('更新章节分类请求已取消');
                                          } else {
                                            console.error('更新章节分类时发生错误:', error);
                                            setToast({ message: '更新章节分类失败，请稍后重试', type: 'error' });
                                          }
                                        } finally {
                                          setIsUpdatingCategory(false);
                                        }
                                      }}
                                    >
                                      {/* 根据分类列表是否为空显示不同的提示文本 */}
                                      <option value="" disabled>
                                        {chapterCategories.length === 0 ? '请先点击上放蓝色加号添加章节' : '请选择章节'}
                                      </option>
                                      {chapterCategories.map((category) => (
                                        <option
                                          key={category.id}
                                          value={category.chapters_category}
                                        >
                                          {category.chapters_category}
                                        </option>
                                      ))}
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
                                        placeholder.className = 'w-16 h-10 bg-white/10 rounded-md flex items-center justify-center text-white/60 text-xs';
                                        placeholder.textContent = '暂无封面';
                                        target.parentNode?.appendChild(placeholder);
                                      }}
                                    />
                                  ) : (
                                    <div className="w-16 h-10 bg-white/10 rounded-md flex items-center justify-center text-white/60 text-xs shadow-sm">
                                      暂无封面
                                    </div>
                                  )}
                                </div>


                                {/* 视频标题 */}
                                <div className="col-span-1 text-sm font-semibold text-white">
                                  {chapter.title}
                                </div>

                                {/* 视频简介 */}
                                <div className="hidden md:block col-span-1 text-xs text-white/60 truncate">
                                  {chapter.description}
                                </div>



                                {/* 转码状态按钮 - 实现鼠标悬停提示和点击交互 */}
                                <div className="hidden md:block col-span-1 text-xs">
                                  {/* MP4格式视频直接显示已转码，无需提示 */}
                                  {((chapter as any).video_url && (chapter as any).video_url.toLowerCase().endsWith('.mp4')) ? (
                                    <span className="px-3 py-1 rounded-full font-medium bg-green-500/20 text-green-300">
                                      已转码
                                    </span>
                                  ) : (
                                    /* 非MP4格式视频显示可交互的转码状态 */
                                    <button
                                      onClick={async () => {
                                        const courseId = activeTab || chapter.course_id;
                                        if (!courseId) {
                                          setToast({ message: '无法获取课程ID，无法操作', type: 'error' });
                                          return;
                                        }

                                        const currentStatus = chapter.transcoding_status;

                                        try {
                                          if (currentStatus === 'PROCESSING') {
                                            // 主动查询腾讯云转码状态，并回写数据库
                                            const chapterResponse = await fetch(`/api/tencent/query-transcoding-status?chapterId=${chapter.id}`);
                                            const chapterData = await chapterResponse.json();

                                            if (chapterResponse.ok && chapterData?.success && chapterData?.data) {

                                              // 使用最新状态更新本地数据
                                              const chapterInfo = chapterData.data;
                                              updateChapterLocally(chapter.id, {
                                                transcoding_status: chapterInfo.transcoding_status,
                                                transcoding_task_id: chapterInfo.transcoding_task_id,
                                                video_url: chapterInfo.video_url || chapter.video_url,
                                                cover_image_url: chapterInfo.cover_image_url || chapter.cover_image_url
                                              });

                                              if (chapterInfo.transcoding_status === 'FINISH') {
                                                setToast({ message: '转码已完成', type: 'success' });
                                              } else if (chapterInfo.transcoding_status === 'FAILED') {
                                                setToast({ message: '转码失败', type: 'error' });
                                              } else {
                                                setToast({ message: '转码状态已刷新', type: 'success' });
                                              }
                                            } else {
                                              setToast({ message: '查询转码状态失败', type: 'error' });
                                            }
                                          } else {
                                            // 新建转码任务，使用原视频地址进行转码
                                            if (!confirm('确定要开始转码吗？')) {
                                              return;
                                            }

                                            // 立即更新本地状态为PROCESSING，提供即时反馈
                                            updateChapterLocally(chapter.id, {
                                              transcoding_status: 'PROCESSING'
                                            });

                                            // 调用转码API
                                            const response = await fetch(`/api/courses/${courseId}/chapters/${chapter.id}/transcode`, {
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
                                              // 更新转码任务ID
                                              updateChapterLocally(chapter.id, {
                                                transcoding_task_id: data.transcoding_task_id
                                              });

                                              // 启动轮询，检查转码状态
                                              startPolling();
                                              setToast({ message: '已开始转码', type: 'success' });
                                            } else {
                                              // API调用失败，恢复原状态
                                              updateChapterLocally(chapter.id, {
                                                transcoding_status: chapter.transcoding_status || ''
                                              });
                                              setToast({ message: '创建转码任务失败：' + data.error, type: 'error' });
                                            }
                                          }
                                        } catch (error) {
                                          console.error('操作失败:', error);
                                          // 发生异常，恢复原状态
                                          updateChapterLocally(chapter.id, {
                                            transcoding_status: chapter.transcoding_status || ''
                                          });
                                          setToast({ message: '操作失败，请稍后重试', type: 'error' });
                                        }
                                      }}
                                      className={`px-3 py-1 rounded-full font-medium transition-all duration-200 hover:shadow-md ${chapter.transcoding_status === 'FINISH' ? 'bg-green-500/20 text-green-300' : chapter.transcoding_status === 'PROCESSING' ? 'bg-yellow-500/20 text-yellow-300 hover:bg-yellow-500/30 cursor-pointer' : 'bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer'}`}
                                      title={chapter.transcoding_status === 'FINISH' ? '' : chapter.transcoding_status === 'PROCESSING' ? '点击刷新转码状态' : '点击开始转码,未转码的视频可能在小程序无法播放'}
                                    >
                                      {/* 显示当前转码状态 */}
                                      {chapter.transcoding_status === 'FINISH' ? '已转码' : chapter.transcoding_status === 'PROCESSING' ? '转码中' : '未转码'}
                                    </button>
                                  )}
                                </div>

                                {/* 操作按钮 */}
                                <div className="col-span-1">
                                  <div className="flex space-x-1">
                                    <button
                                      onClick={() => handleEdit(chapter.id)}
                                      className="text-primary hover:text-primary/80 transition-all duration-200 hover:scale-105 text-xs"
                                    >
                                      修改
                                    </button>
                                    <button
                                      onClick={() => handleDelete(chapter.id)}
                                      className="text-red-400 hover:text-red-300 transition-all duration-200 hover:scale-105 text-xs"
                                    >
                                      删除
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  /* 空状态 */
                  <div className="px-6 py-16 text-center text-white/60">
                    <div className="inline-block p-6 bg-white/5 rounded-full mb-4">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-white/60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    <p className="text-base font-medium text-white">暂无章节数据</p>
                    <p className="text-xs mt-2">点击上方蓝色加号添加章节分类</p>
                  </div>
                )}
              </div>
            </div>


          </div>
        </div>
      </div>

      {/* 课程创建弹窗 */}
      <CourseCreateModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onSuccess={handleCourseCreated}
        userId={userId}
        isEditMode={isEditMode}
        courseData={selectedCourse}
      />

      {/* 视频上传弹窗 */}
      {currentCourse && (
        <VideoUploadModal
          isOpen={isVideoModalOpen}
          onClose={handleCloseVideoModal}
          onSuccess={handleVideoUploadSuccess}
          courseInfo={{
            course_id: (currentCourse as any).course_id || currentCourse.course_id,
            title: currentCourse.title,
            description: currentCourse.description,
            cover_image: currentCourse.cover_image || ''
          }}
          chapterCategories={chapterCategories} // 传递章节分类数据
          chapters={chapters} // 传递章节数据用于计算序号
        />
      )}

      {/* 章节编辑弹窗 */}
      <ChapterEditModalNew
        isOpen={isEditModalOpen}
        onClose={handleChapterClose}
        chapter={selectedChapter}
        onSave={handleChapterSave}
      />

      {/* 章节分类编辑模态框 */}
      {showEditCategoryModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={closeEditCategoryModal}
          onKeyDown={handleEditCategoryKeyDown}
          tabIndex={0}
        >
          <div
            className="bg-slate-800 text-white rounded-lg p-6 w-full max-w-md shadow-lg"
            onClick={(e) => e.stopPropagation()} // 防止点击模态框内容关闭模态框
          >
            <h3 className="text-xl font-semibold mb-4 text-white">修改章节分类</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-300 mb-1">章节分类名称 <span className="text-red-400">*</span></label>
              <input
                type="text"
                className={`w-full px-3 py-2 rounded-md focus:outline-none focus:ring-2 text-white placeholder:text-slate-400 ${editingCategoryError ? 'border-red-600 focus:ring-red-500 bg-red-900/30' : 'border-slate-600 focus:ring-blue-500 bg-slate-700'}`}
                value={editingCategoryName}
                onChange={(e) => setEditingCategoryName(e.target.value)}
                placeholder="请输入章节分类名称"
                maxLength={50}
                autoFocus
              />
              {editingCategoryError && <p className="mt-1 text-sm text-red-400">{editingCategoryError}</p>}
              <p className="text-xs text-slate-400 mt-1">{editingCategoryName.length}/50</p>
            </div>

            <div className="flex justify-end space-x-3">
              <button
                className="px-4 py-2 border border-slate-600 rounded-md text-slate-300 hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={closeEditCategoryModal}
              >
                取消
              </button>
              <button
                className={`px-4 py-2 rounded-md text-white transition-colors ${editingCategoryName.trim() && !editingCategoryError ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500' : 'bg-blue-300 cursor-not-allowed'}`}
                onClick={handleSaveCategoryName}
                disabled={!editingCategoryName.trim() || !!editingCategoryError}
              >
                保存修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast通知组件 */}
      <ToastNotification toast={toast} onClose={handleCloseToast} />

      {/* 课程预览模态框 */}
      <CoursePreviewModal
        isOpen={showPreviewModal}
        onClose={() => setShowPreviewModal(false)}
        courseTitle={currentCourse?.title || ''}
        courseDescription={currentCourse?.description || ''}
        courseCover={currentCourse?.cover_image || ''}
        chapters={chapterCategories.map(category => ({
          id: category.id,
          name: category.chapters_category,
          duration: '',
          videos: chapters
            .filter(chapter => chapter.category_id === category.id)
            .map(chapter => ({
              id: chapter.id,
              name: chapter.title,
              duration: '12:30',
              chapter_id: chapter.category_id,
              url: chapter.video_url || ''
            }))
        }))}
      />
    </div>
  );
}

// ... existing code ...

// 所有状态变量和处理函数已移至组件内部
