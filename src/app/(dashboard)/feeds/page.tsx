"use client";
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ToastNotification } from '@/components/ToastNotification';
import CustomSelect from '@/components/CustomSelect';
import { LazyImage } from '@/components/LazyImage';

// 定义场景分类数据类型
interface FeedsCategory {
  id: string;
  feed_name: string;
  sort_number: number;
  scene_status: boolean;
}

// 定义人物风格标签类型
interface CharacterStyleTag {
  id: string;
  name: string;
  color: string;
}

// 定义feed数据类型
interface Feed {
  id: string;
  img_url: string | null;
  feed_title: string | null;
  feed_itme: string | null;
  category_id: string;
  character_style: string | null;
  status: boolean;
  sort_number: number | null;
  img_source: string | null;
  prompt_top?: string | null;
  prompt_top1?: string | null;
  prompt_top2?: string | null;
  prompt_bottom?: string | null;
  prompt_shoes?: string | null;
  prompt_accessories?: string | null;
  prompt_scene?: string | null;
  suitable_scenes?: string[] | null;
  suitable_seasons?: string[] | null;
  ai_analyzed_at?: string | null;
  feeds_category?: { feed_name: string };
}





// 人物风格标签数据
const characterStyleTags: CharacterStyleTag[] = [
  { id: 'natural', name: '自然型', color: '#FFB88C' },
  { id: 'elegant', name: '优雅型', color: '#87CEFA' },
  { id: 'romantic', name: '浪漫型', color: '#FFB6C1' },
  { id: 'dramatic', name: '戏剧型', color: '#98FB98' },
  { id: 'classic', name: '古典型', color: '#DDA0DD' },
  { id: 'boyish', name: '少年型', color: '#B0E0E6' },
  { id: 'girlish', name: '少女型', color: '#90EE90' },
  { id: 'avant-garde', name: '前卫型', color: '#FFC0CB' }
];

const seasonOptions = ['春', '夏', '秋', '冬'] as const;
const sceneOptions = [
  '日常通勤、休闲职场',
  '行业峰会、公开演讲、讲课',
  '艺术看展、下午茶、文化艺术沙龙',
  '商务酒会、社交宴会',
  '周末漫步、城市微度假、朋友休闲小聚',
] as const;

const parseStyleTagsFromValue = (value: string | null | undefined): string[] => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
    }
  } catch {
    // ignore parse errors and fallback to plain text style value
  }
  const text = value.trim();
  return text ? [text] : [];
};

const getAnalyzedTime = (feed: Feed): number => {
  if (!feed.ai_analyzed_at) return 0;
  const time = Date.parse(feed.ai_analyzed_at);
  return Number.isNaN(time) ? 0 : time;
};

const compareFeedsByAnalysisTime = (a: Feed, b: Feed): number => {
  const analyzedDiff = getAnalyzedTime(b) - getAnalyzedTime(a);
  if (analyzedDiff !== 0) return analyzedDiff;

  const sortDiff = (a.sort_number ?? Number.MAX_SAFE_INTEGER) - (b.sort_number ?? Number.MAX_SAFE_INTEGER);
  if (sortDiff !== 0) return sortDiff;

  return a.id.localeCompare(b.id);
};

// 开关组件
const Switch = ({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) => {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center h-5 w-10 rounded-full transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 ${checked ? 'bg-green-500' : 'bg-gray-700'}`}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-300 ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  );
};

// 定义上传任务状态类型
type UploadStatus = 'pending' | 'uploading' | 'success' | 'failed';

// 定义上传任务类型
interface UploadTask {
  id: string;
  file: File;
  categoryId: string;
  status: UploadStatus;
  progress: number;
  error?: string;
  retryCount: number;
  sortNumber?: number; // 分配的sort_number，可选属性
}

// 定义图片上传相关类型
interface UploadProgress {
  [key: string]: number;
}

// 定义上传结果类型
interface UploadResult {
  success: boolean;
  taskId: string;
  data?: any;
  error?: string;
}

// 定义拖拽配置参数
const DRAG_CONFIG = {
  maxConcurrentUpdates: 5,
  dragTimeout: 3000,
  rollbackDelay: 500,
  batchSize: 20,
  debounceTime: 100
};

export default function FeedsPage() {
  // 路由相关
  const router = useRouter();
  
  // 状态管理
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [categories, setCategories] = useState<FeedsCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [sortIssuesByCategory, setSortIssuesByCategory] = useState<Record<string, { hasDuplicates: boolean; hasInvalid: boolean }>>({});
  const [isFixingSortNumbers, setIsFixingSortNumbers] = useState(false);
  
  // 模态框状态
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [showEditCategoryModal, setShowEditCategoryModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  
  // 表单状态
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState<FeedsCategory | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  
  // 图片上传相关状态
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({});
  const [isUploading, setIsUploading] = useState(false);
  const [uploadQueueActive, setUploadQueueActive] = useState(false);
  const [maxConcurrentUploads] = useState(5); // 限制最大并发上传数
  
  // 编辑状态
  const [editingFeedId, setEditingFeedId] = useState<string | null>(null);
  const [editingFeedField, setEditingFeedField] = useState<'title' | 'item' | 'source' | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');
  
  // 人物风格标签选择状态
  const [selectedStyleTags, setSelectedStyleTags] = useState<{ [feedId: string]: string[] }>({});
  
  // 模态窗状态管理
  const [showStyleModal, setShowStyleModal] = useState(false);
  const [currentFeedForStyle, setCurrentFeedForStyle] = useState<Feed | null>(null);

  const [showPromptModal, setShowPromptModal] = useState(false);
  const [currentFeedForPrompt, setCurrentFeedForPrompt] = useState<Feed | null>(null);
  const [promptDraft, setPromptDraft] = useState({
    prompt_top: '',
    prompt_top1: '',
    prompt_top2: '',
    prompt_bottom: '',
    prompt_shoes: '',
    prompt_accessories: '',
    prompt_scene: '',
  });
  const [seasonDraft, setSeasonDraft] = useState<string[]>([]);
  const [sceneDraft, setSceneDraft] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeForce, setAnalyzeForce] = useState(false);

  // 批量AI分析（仅当前分类，跳过已分析）
  const [showBatchAnalyzeModal, setShowBatchAnalyzeModal] = useState(false);
  const [batchCategory, setBatchCategory] = useState<FeedsCategory | null>(null);
  const [batchForce, setBatchForce] = useState(false);
  const [batchStarted, setBatchStarted] = useState(false);
  const [batchPaused, setBatchPaused] = useState(false);
  const [batchTotal, setBatchTotal] = useState(0);
  const [batchDone, setBatchDone] = useState(0);
  const [batchSuccess, setBatchSuccess] = useState(0);
  const [batchRunning, setBatchRunning] = useState(0);
  const [batchFailed, setBatchFailed] = useState<Array<{ id: string; error: string }>>([]);

  const batchConcurrency = 2;
  const batchQueueRef = useRef<string[]>([]);
  const batchRunningRef = useRef(0);
  const batchPausedRef = useRef(false);
  const batchActiveRef = useRef(false);
  
  // 分类展开状态
  const [expandedCategories, setExpandedCategories] = useState<{ [key: string]: boolean }>({});
  
  // 图片预览状态
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  
  // 拖拽状态管理
  const [draggedItem, setDraggedItem] = useState<Feed | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [dragOverItem, setDragOverItem] = useState<Feed | null>(null);
  const [dragOverPosition, setDragOverPosition] = useState<'before' | 'after' | null>(null);
  const [dragTimeoutId, setDragTimeoutId] = useState<NodeJS.Timeout | null>(null);
  
  // 预加载图片
  const preloadImages = useCallback((images: string[]) => {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(() => {
        images.forEach(src => {
          if (src) {
            const img = new Image();
            img.src = src;
          }
        });
      });
    } else {
      // 降级处理：使用setTimeout
      setTimeout(() => {
        images.forEach(src => {
          if (src) {
            const img = new Image();
            img.src = src;
          }
        });
      }, 100);
    }
  }, []);
  
  // 处理分类展开/折叠
  const handleToggleCategory = (categoryId: string, isExpanded: boolean) => {
    setExpandedCategories(prev => ({
      ...prev,
      [categoryId]: !isExpanded
    }));

    // 当分类展开时，预加载该分类下的图片
    if (!isExpanded) {
      const categoryFeeds = feedsByCategory[categoryId] || [];
      const imagesToPreload = categoryFeeds
        .slice(0, 20) // 预加载前20张图片
        .map(feed => feed.img_url)
        .filter((src): src is string => src !== null && src !== undefined);
      
      preloadImages(imagesToPreload);
    }
  };
  
  // 获取数据
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // 获取场景分类
      const categoriesResponse = await fetch('/api/feeds?category=true');
      
      // 检查响应状态
      if (!categoriesResponse.ok) {
        throw new Error(`获取场景分类失败: ${categoriesResponse.status}`);
      }
      
      const categoriesData = await categoriesResponse.json();
      
      // 验证数据格式
      if (Array.isArray(categoriesData.data)) {
        setCategories(categoriesData.data);
      } else {
        throw new Error('获取场景分类数据格式错误');
      }
      
      // 获取feed列表，添加足够大的limit参数，确保获取所有记录
      const feedsResponse = await fetch('/api/feeds?limit=1000');
      
      // 检查响应状态
      if (!feedsResponse.ok) {
        throw new Error(`获取feed列表失败: ${feedsResponse.status}`);
      }
      
      const feedsData = await feedsResponse.json();
      
      // 验证数据格式
      if (Array.isArray(feedsData.data)) {
        setFeeds(feedsData.data);
        
        // 初始化标签选择状态
        const initialSelectedTags: { [feedId: string]: string[] } = {};
        feedsData.data.forEach((feed: Feed) => {
          initialSelectedTags[feed.id] = parseStyleTagsFromValue(feed.character_style);
        });
        setSelectedStyleTags(initialSelectedTags);
        
        // 内联排序号检测逻辑：重复值 + 非法值（null/<=0/非整数），避免循环依赖
        const duplicateCounts: Record<string, Record<number, number>> = {};
        const invalidByCategory: Record<string, boolean> = {};
        
        // 初始化计数对象
        categoriesData.data.forEach((category: FeedsCategory) => {
          duplicateCounts[category.id] = {};
          invalidByCategory[category.id] = false;
        });
        
        // 统计每个分类下的sort_number出现次数
        feedsData.data.forEach((feed: Feed) => {
          const categoryId = feed.category_id;
          const sortNumberRaw = (feed as any)?.sort_number;
          
          if (!duplicateCounts[categoryId]) {
            duplicateCounts[categoryId] = {};
            invalidByCategory[categoryId] = false;
          }

          const n = typeof sortNumberRaw === 'number' ? sortNumberRaw : Number(sortNumberRaw);
          if (!Number.isInteger(n) || n <= 0) {
            invalidByCategory[categoryId] = true;
            return;
          }

          duplicateCounts[categoryId][n] = (duplicateCounts[categoryId][n] || 0) + 1;
        });
        
        // 检查是否有重复值
        let hasIssues = false;
        const nextIssuesByCategory: Record<string, { hasDuplicates: boolean; hasInvalid: boolean }> = {};
        for (const categoryId in duplicateCounts) {
          let catHasDup = false;
          for (const sortNumber in duplicateCounts[categoryId]) {
            if (duplicateCounts[categoryId][sortNumber] > 1) {
              hasIssues = true;
              catHasDup = true;
              console.warn(`分类 ${categoryId} 中发现重复的sort_number: ${sortNumber}`);
            }
          }
          const catHasInvalid = !!invalidByCategory[categoryId];
          if (catHasInvalid) hasIssues = true;
          nextIssuesByCategory[categoryId] = { hasDuplicates: catHasDup, hasInvalid: catHasInvalid };
        }

        setSortIssuesByCategory(nextIssuesByCategory);
        
        if (hasIssues) {
          setToast({ 
            message: '检测到异常的排序号（重复/缺失），建议修复', 
            type: 'error' 
          });
        }
      } else {
        throw new Error('获取feed列表数据格式错误');
      }
    } catch (error: any) {
      console.error('获取数据失败:', error);
      setToast({ message: `获取数据失败: ${error.message}`, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleFixSortNumbers = useCallback(async (categoryId?: string) => {
    if (isFixingSortNumbers) return;
    setIsFixingSortNumbers(true);
    try {
      const resp = await fetch('/api/feeds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'repair', categoryId }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || `修复失败: ${resp.status}`);
      }
      setToast({ message: '排序号已修复', type: 'success' });
      await fetchData();
    } catch (e: any) {
      setToast({ message: `修复排序号失败: ${e?.message || '未知错误'}`, type: 'error' });
    } finally {
      setIsFixingSortNumbers(false);
    }
  }, [fetchData, isFixingSortNumbers]);

  // 初始加载数据
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  // ESC键关闭模态窗
  useEffect(() => {
    const handleEscKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (showStyleModal) setShowStyleModal(false);
      if (showPromptModal) setShowPromptModal(false);
      if (showBatchAnalyzeModal) setShowBatchAnalyzeModal(false);
    };
    
    // 添加事件监听器
    window.addEventListener('keydown', handleEscKey);
    
    // 清理事件监听器
    return () => {
      window.removeEventListener('keydown', handleEscKey);
    };
  }, [showStyleModal, showPromptModal, showBatchAnalyzeModal]);
  
  // 分组feed数据
  const feedsByCategory = useMemo(() => {
    const grouped: Record<string, Feed[]> = {};
    
    // 初始化分组
    categories.forEach(category => {
      grouped[category.id] = [];
    });
    
    // 分配feed到对应分类
    feeds.forEach(feed => {
      if (feed.category_id) {
        // 如果分类不存在，创建一个新的分类组
        if (!grouped[feed.category_id]) {
          grouped[feed.category_id] = [];
        }
        grouped[feed.category_id].push(feed);
      } else {
        // 处理没有分类ID的feed
        console.warn('Feed没有分类ID:', feed.id);
      }
    });
    
    // 排序：每个分类内按 AI 分析时间从新到旧展示，未分析的记录稳定排在后面。
    Object.keys(grouped).forEach(categoryId => {
      grouped[categoryId].sort(compareFeedsByAnalysisTime);
    });
    
    return grouped;
  }, [feeds, categories]);
  
  // 添加场景分类
  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      setToast({ message: '场景分类名称不能为空', type: 'error' });
      return;
    }
    
    try {
      const response = await fetch('/api/feeds?category=true', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feed_name: newCategoryName.trim() })
      });
      
      const data = await response.json();
      if (data.data) {
        setCategories(prev => [...prev, data.data]);
        setShowAddCategoryModal(false);
        setNewCategoryName('');
        setToast({ message: '场景分类添加成功', type: 'success' });
      } else {
        setToast({ message: `添加失败: ${data.error}`, type: 'error' });
      }
    } catch (error: any) {
      setToast({ message: `添加失败: ${error.message}`, type: 'error' });
    }
  };
  
  // 编辑场景分类
  const handleEditCategory = async () => {
    if (!editingCategory || !editingCategoryName.trim()) {
      setToast({ message: '场景分类名称不能为空', type: 'error' });
      return;
    }
    
    try {
      const response = await fetch('/api/feeds?category=true', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingCategory.id,
          feed_name: editingCategoryName.trim()
        })
      });
      
      const data = await response.json();
      if (data.data) {
        setCategories(prev => prev.map(cat => 
          cat.id === editingCategory.id ? data.data : cat
        ));
        setShowEditCategoryModal(false);
        setEditingCategory(null);
        setEditingCategoryName('');
        setToast({ message: '场景分类编辑成功', type: 'success' });
      } else {
        setToast({ message: `编辑失败: ${data.error}`, type: 'error' });
      }
    } catch (error: any) {
      setToast({ message: `编辑失败: ${error.message}`, type: 'error' });
    }
  };
  
  // 删除场景分类
  const handleDeleteCategory = async (category: FeedsCategory) => {
    if (confirm('确定要删除该场景分类吗？')) {
      try {
        const response = await fetch(`/api/feeds?category=true&id=${category.id}`, {
          method: 'DELETE'
        });
        
        const data = await response.json();
        if (data.data?.success) {
          setCategories(prev => prev.filter(cat => cat.id !== category.id));
          setFeeds(prev => prev.filter(feed => feed.category_id !== category.id));
          setToast({ message: '场景分类删除成功', type: 'success' });
        } else {
          setToast({ message: `删除失败: ${data.error}`, type: 'error' });
        }
      } catch (error: any) {
        setToast({ message: `删除失败: ${error.message}`, type: 'error' });
      }
    }
  };

  // 切换分类状态
  const handleToggleCategoryStatus = async (category: FeedsCategory) => {
    try {
      // 计算新状态
      const newStatus = !category.scene_status;
      
      // 乐观更新本地状态
      const updatedCategories = categories.map(cat => 
        cat.id === category.id ? { ...cat, scene_status: newStatus } : cat
      );
      setCategories(updatedCategories);
      
      // 调用API更新分类状态，直接传递新状态，并添加category=true查询参数
      const response = await fetch('/api/feeds?category=true', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: category.id,
          scene_status: newStatus
        })
      });
      
      const data = await response.json();
      if (!data.data) {
        // API调用失败，恢复本地状态
        setCategories(prev => prev.map(cat => 
          cat.id === category.id ? { ...cat, scene_status: category.scene_status } : cat
        ));
        setToast({ message: `状态更新失败: ${data.error}`, type: 'error' });
      } else {
        // API调用成功，使用返回的数据更新本地状态
        setCategories(prev => prev.map(cat => 
          cat.id === category.id ? data.data : cat
        ));
        setToast({ message: '状态更新成功', type: 'success' });
      }
    } catch (error: any) {
      // 网络错误，恢复本地状态
      setCategories(prev => prev.map(cat => 
        cat.id === category.id ? { ...cat, scene_status: category.scene_status } : cat
      ));
      setToast({ message: `状态更新失败: ${error.message}`, type: 'error' });
    }
  };
  
  // 图片上传处理
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      // 过滤出图片文件
      const imageFiles = files.filter(file => file.type.startsWith('image/'));
      setSelectedFiles(imageFiles);
      
      // 如果有非图片文件，显示提示
      if (files.length !== imageFiles.length) {
        setToast({ message: '只支持图片格式文件，已自动过滤非图片文件', type: 'error' });
      }
    }
  };
  
  // 上传单个文件到腾讯云COS
  const uploadToCos = async (file: File, onProgress: (progress: number) => void): Promise<string> => {
    return new Promise(async (resolve, reject) => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("folder", "feeds");
        
        // 创建XHR请求以获取上传进度
        const xhr = new XMLHttpRequest();
        
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const progress = Math.round((event.loaded / event.total) * 100);
            onProgress(progress);
          }
        };
        
        xhr.onload = async () => {
          if (xhr.status === 200) {
            const data = JSON.parse(xhr.responseText);
            if (data.url) {
              resolve(data.url as string);
            } else {
              reject(new Error('上传失败：未返回URL'));
            }
          } else {
            reject(new Error(`上传失败：HTTP ${xhr.status} ${xhr.statusText}`));
          }
        };
        
        xhr.onerror = () => {
          reject(new Error('上传失败：网络异常'));
        };
        
        xhr.ontimeout = () => {
          reject(new Error('上传失败：请求超时'));
        };
        
        xhr.open('POST', '/api/uploads/cos');
        xhr.timeout = 30000; // 30秒超时
        xhr.send(formData);
      } catch (error) {
        console.error('上传到COS时发生错误:', error);
        reject(new Error(`上传失败：${error instanceof Error ? error.message : '未知错误'}`));
      }
    });
  };
  
  // 创建上传任务
  const createUploadTasks = (files: File[], categoryId: string): UploadTask[] => {
    return files.map(file => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      file,
      categoryId,
      status: 'pending',
      progress: 0,
      retryCount: 0
    }));
  };

  // 执行单个上传任务
  const executeUploadTask = async (task: UploadTask): Promise<UploadResult> => {
    return new Promise(async (resolve) => {
      // 更新任务状态为上传中
      setUploadTasks(prev => prev.map(t => 
        t.id === task.id ? { ...t, status: 'uploading', progress: 0 } : t
      ));
      setUploadProgress(prev => ({ ...prev, [task.id]: 0 }));

      try {
        // 上传文件到腾讯云COS
        const url = await uploadToCos(task.file, (progress) => {
          setUploadTasks(prev => prev.map(t => 
            t.id === task.id ? { ...t, progress } : t
          ));
          setUploadProgress(prev => ({ ...prev, [task.id]: progress }));
        });
        
        // 创建feed，使用任务自带的categoryId和分配的sort_number
        const feedData = {
          img_url: url,
          feed_title: null,
          feed_itme: null,
          category_id: task.categoryId,
          character_style: null,
          status: true,
          img_source: null,
          sort_number: task.sortNumber // 传递分配的sort_number，如果未提供，后端会自动生成
        };
        
        const response = await fetch('/api/feeds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(feedData)
        });
        
        const data = await response.json();
        if (!data.data) {
          throw new Error(data.error || '创建Feed失败');
        }
        
        // 更新任务状态为成功
        setUploadTasks(prev => prev.map(t => 
          t.id === task.id ? { ...t, status: 'success', progress: 100 } : t
        ));
        setUploadProgress(prev => ({ ...prev, [task.id]: 100 }));
        
        resolve({ success: true, taskId: task.id, data: data.data });
      } catch (error: any) {
        const errorMessage = error.message;
        console.error(`文件 ${task.file.name} 上传失败:`, errorMessage);
        
        // 更新任务状态为失败
        setUploadTasks(prev => prev.map(t => 
          t.id === task.id ? { 
            ...t, 
            status: 'failed', 
            progress: 0, 
            error: errorMessage,
            retryCount: t.retryCount + 1
          } : t
        ));
        setUploadProgress(prev => ({ ...prev, [task.id]: 0 }));
        
        resolve({ success: false, taskId: task.id, error: errorMessage });
      }
    });
  };

  // 上传队列管理
  const processUploadQueue = async () => {
    setUploadQueueActive(true);
    
    try {
      let activeTasks = 0;
      const pendingTasks = uploadTasks.filter(task => task.status === 'pending');
      const taskIterator = pendingTasks.values();
      
      // 控制并发上传
      const executeNextTask = async () => {
        const nextTask = taskIterator.next();
        if (nextTask.done) {
          // 所有任务处理完毕
          if (activeTasks === 0) {
            setUploadQueueActive(false);
            
            // 统计结果
            const successfulTasks = uploadTasks.filter(task => task.status === 'success');
            const failedTasks = uploadTasks.filter(task => task.status === 'failed');
            
            // 显示上传结果
            if (successfulTasks.length > 0) {
              setToast({ 
                message: `成功上传 ${successfulTasks.length} 个文件`, 
                type: 'success' 
              });
            }
            
            if (failedTasks.length > 0) {
              // 显示失败的文件列表
              const failedFileNames = failedTasks.map(task => task.file.name).join('、');
              setToast({ 
                message: `上传失败 ${failedTasks.length} 个文件: ${failedFileNames}`, 
                type: 'error' 
              });
            }
            
            // 如果有文件上传成功，刷新数据
            if (successfulTasks.length > 0) {
              fetchData(); // 重新获取数据
            }
          }
          return;
        }
        
        activeTasks++;
        const task = nextTask.value;
        
        await executeUploadTask(task);
        
        activeTasks--;
        executeNextTask(); // 继续执行下一个任务
      };
      
      // 启动指定数量的并发任务
      for (let i = 0; i < Math.min(maxConcurrentUploads, pendingTasks.length); i++) {
        executeNextTask();
      }
    } catch (error: any) {
      console.error('上传队列处理错误:', error);
      setUploadQueueActive(false);
    }
  };

  // 重试单个上传任务
  const retryUploadTask = (taskId: string) => {
    setUploadTasks(prev => prev.map(task => 
      task.id === taskId ? { ...task, status: 'pending', retryCount: task.retryCount + 1, error: undefined } : task
    ));
    
    // 如果队列未激活，重新启动队列
    if (!uploadQueueActive) {
      processUploadQueue();
    }
  };

  // 重试所有失败的上传任务
  const retryAllFailedTasks = () => {
    setUploadTasks(prev => prev.map(task => 
      task.status === 'failed' ? { ...task, status: 'pending', retryCount: task.retryCount + 1, error: undefined } : task
    ));
    
    // 重新启动队列
    processUploadQueue();
  };

  // 当uploadTasks变化时，自动触发上传队列处理
  useEffect(() => {
    // 检查是否有pending状态的任务
    const hasPendingTasks = uploadTasks.some(task => task.status === 'pending');
    
    // 只有当有pending任务且队列未激活时，才启动上传队列
    if (hasPendingTasks && !uploadQueueActive) {
      processUploadQueue();
    }
  }, [uploadTasks, uploadQueueActive]);

  // 当所有任务完成后，自动关闭模态框并刷新数据
  useEffect(() => {
    // 检查是否所有任务都完成了（成功或失败）
    const allTasksCompleted = uploadTasks.length > 0 && 
                             uploadTasks.every(task => 
                               task.status === 'success' || task.status === 'failed'
                             );
    
    // 如果所有任务都完成了，关闭模态框并重置状态
    if (allTasksCompleted && showUploadModal) {
      // 检查是否有成功上传的任务
      const hasSuccessfulTasks = uploadTasks.some(task => task.status === 'success');
      
      // 延迟关闭，给用户时间查看结果
      const timer = setTimeout(() => {
        // 如果有成功上传的任务，刷新数据
        if (hasSuccessfulTasks) {
          fetchData(); // 重新获取数据，更新页面
        }
        
        // 关闭模态框并重置状态
        setShowUploadModal(false);
        setSelectedCategoryId('');
        setUploadTasks([]);
      }, 2000);
      
      return () => clearTimeout(timer);
    }
  }, [uploadTasks, showUploadModal, fetchData]);

  // 主上传处理函数
  const handleUpload = async () => {
    if (selectedFiles.length === 0 || !selectedCategoryId) {
      setToast({ message: '请选择图片和场景分类', type: 'error' });
      return;
    }
    
    setIsUploading(true);
    setUploadProgress({});
    
    try {
      // 验证文件大小，限制最大20MB
      const maxFileSize = 20 * 1024 * 1024; // 20MB
      const validFiles = selectedFiles.filter(file => file.size <= maxFileSize);
      const oversizedFiles = selectedFiles.filter(file => file.size > maxFileSize);
      
      if (oversizedFiles.length > 0) {
        setToast({ 
          message: `图片大小不能超过20MB，已自动过滤 ${oversizedFiles.length} 个超大文件`, 
          type: 'error' 
        });
        
        // 如果所有文件都超大，直接返回
        if (validFiles.length === 0) {
          setIsUploading(false);
          setUploadProgress({});
          return;
        }
      }
      
      // 直接基于当前内存数据计算最大序号，避免额外两次网络请求
      const maxSortNumber = feeds.reduce((max, feed) => {
        if (feed.category_id !== selectedCategoryId) return max;
        return Math.max(max, feed.sort_number || 0);
      }, 0);
      
      // 创建上传任务，传入当前分类ID和分配的sort_number
      const tasks = validFiles.map((file, index) => ({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        file,
        categoryId: selectedCategoryId,
        status: 'pending' as UploadStatus,
        progress: 0,
        retryCount: 0,
        sortNumber: maxSortNumber + index + 1 // 为每个文件分配递增的sort_number
      }));
      setUploadTasks(tasks);
      
      // 清空选择的文件
      setSelectedFiles([]);
      
      // 启动上传队列 - 现在由useEffect自动处理，无需同步调用
    } catch (error: any) {
      console.error('上传过程中发生错误:', error);
      setToast({ message: `上传失败: ${error.message}`, type: 'error' });
      
      // 清空选择的文件
      setSelectedFiles([]);
      
      // 只有在发生错误时才关闭模态框
      setShowUploadModal(false);
      setSelectedCategoryId('');
      setUploadTasks([]);
    } finally {
      setIsUploading(false);
    }
  };
  
  // 拖拽开始事件处理
  const handleFeedDragStart = (e: React.DragEvent, feed: Feed) => {
    // 设置拖拽数据
    e.dataTransfer.setData('application/json', JSON.stringify({ type: 'feed', data: feed }));
    e.dataTransfer.effectAllowed = 'move';
    
    // 更新拖拽状态
    setDraggedItem(feed);
    
    // 设置拖拽超时
    const timeout = setTimeout(() => {
      setDraggedItem(null);
      setDragOverItem(null);
      setDragOverPosition(null);
    }, DRAG_CONFIG.dragTimeout);
    setDragTimeoutId(timeout);
  };
  
  // 拖拽经过事件处理
  const handleFeedDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };
  
  // 拖拽进入事件处理
  const handleFeedDragEnter = (e: React.DragEvent, feed: Feed) => {
    e.preventDefault();
    
    // 计算拖拽位置
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const position = y < rect.height / 2 ? 'before' : 'after';
    
    setDragOverItem(feed);
    setDragOverPosition(position);
  };
  
  // 拖拽离开事件处理
  const handleFeedDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverItem(null);
    setDragOverPosition(null);
  };
  
  // 拖拽结束事件处理
  const handleFeedDragEnd = () => {
    // 清除拖拽超时
    if (dragTimeoutId) {
      clearTimeout(dragTimeoutId);
      setDragTimeoutId(null);
    }
    
    // 重置拖拽状态
    setDraggedItem(null);
    setDragOverItem(null);
    setDragOverPosition(null);
  };
  
  // 拖拽放置事件处理
  const handleFeedDrop = async (e: React.DragEvent, targetFeed: Feed) => {
    e.preventDefault();
    
    // 清除拖拽超时
    if (dragTimeoutId) {
      clearTimeout(dragTimeoutId);
      setDragTimeoutId(null);
    }
    
    // 验证拖拽状态
    if (!draggedItem) {
      return;
    }
    
    // 检查是否拖拽到自身
    if (draggedItem.id === targetFeed.id) {
      // 重置拖拽状态
      setDraggedItem(null);
      setDragOverItem(null);
      setDragOverPosition(null);
      return;
    }
    
    // 检查是否在同一分类内拖拽
    if (draggedItem.category_id !== targetFeed.category_id) {
      setToast({ message: '只能在同一分类内拖拽排序', type: 'error' });
      // 重置拖拽状态
      setDraggedItem(null);
      setDragOverItem(null);
      setDragOverPosition(null);
      return;
    }
    
    // 开始重新排序
    setIsReordering(true);
    
    // 保存原始状态，用于回滚
    const originalFeeds = [...feeds];
    
    try {
      // 获取同一分类的所有feed
      const categoryId = draggedItem.category_id;
      const categoryFeeds = feeds
        .filter(feed => feed.category_id === categoryId)
        .sort(compareFeedsByAnalysisTime);
      
      // 计算新的排序
      const draggedIndex = categoryFeeds.findIndex(feed => feed.id === draggedItem.id);
      const targetIndex = categoryFeeds.findIndex(feed => feed.id === targetFeed.id);
      
      if (draggedIndex === -1 || targetIndex === -1) {
        throw new Error('无法找到拖拽或目标项');
      }
      
      // 创建新的feed数组
      const updatedCategoryFeeds = [...categoryFeeds];
      const [removedFeed] = updatedCategoryFeeds.splice(draggedIndex, 1);
      
      // 根据拖拽位置插入
      const insertIndex = dragOverPosition === 'before' ? targetIndex : targetIndex + 1;
      updatedCategoryFeeds.splice(insertIndex, 0, removedFeed);
      
      // 重新计算sort_number - 对整个分类的feed重新计算连续序号
      const feedsToUpdate = updatedCategoryFeeds.map((feed, index) => ({
        ...feed,
        sort_number: index + 1
      }));
      
      // 验证重新计算的序号是否唯一且连续
      const sortNumbers = feedsToUpdate.map(feed => feed.sort_number);
      const uniqueSortNumbers = new Set(sortNumbers);
      const isUnique = uniqueSortNumbers.size === sortNumbers.length;
      const isContinuous = sortNumbers.every((num, index) => num === index + 1);
      
      if (!isUnique || !isContinuous) {
        console.error('序号计算错误：', { isUnique, isContinuous, sortNumbers });
        throw new Error('序号计算错误，生成了重复或不连续的序号');
      }
      
      // 更新本地状态（乐观更新）
      const updatedFeeds = feeds.map(feed => {
        if (feed.category_id === categoryId) {
          const updatedFeed = feedsToUpdate.find(f => f.id === feed.id);
          return updatedFeed || feed;
        }
        return feed;
      });
      
      setFeeds(updatedFeeds);
      
      // 仅提交序号发生变化的记录，减少无效写入
      const changedFeeds = feedsToUpdate.filter((feed) => {
        const original = categoryFeeds.find((f) => f.id === feed.id);
        return !original || (original.sort_number || 0) !== (feed.sort_number || 0);
      });

      if (changedFeeds.length === 0) {
        setToast({ message: '排序无需更新', type: 'success' });
        return;
      }

      // 批量更新排序，降低网络往返与服务端压力
      const response = await fetch('/api/feeds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: changedFeeds.map((feed) => ({
            id: feed.id,
            sort_number: feed.sort_number
          }))
        })
      });

      if (!response.ok) {
        throw new Error('更新排序失败');
      }
      
      setToast({ message: '排序更新成功', type: 'success' });
    } catch (error) {
      console.error('拖拽排序失败:', error);
      
      // 回滚到原始状态
      setFeeds(originalFeeds);
      
      setToast({ message: `排序更新失败: ${error instanceof Error ? error.message : '未知错误'}`, type: 'error' });
    } finally {
      setIsReordering(false);
      // 重置拖拽状态
      setDraggedItem(null);
      setDragOverItem(null);
      setDragOverPosition(null);
    }
  };
  
  // 双击编辑处理
  const handleDoubleClick = (feed: Feed, field: 'title' | 'item' | 'source') => {
    setEditingFeedId(feed.id);
    setEditingFeedField(field);
    setEditingValue(feed[field === 'title' ? 'feed_title' : field === 'item' ? 'feed_itme' : 'img_source'] || '');
  };
  
  // 编辑输入处理
  const handleEditInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditingValue(e.target.value);
  };
  
  // 保存编辑
  const handleSaveEdit = async () => {
    if (!editingFeedId || !editingFeedField) return;
    
    try {
      const feed = feeds.find(f => f.id === editingFeedId);
      if (!feed) return;
      
      const updateField = editingFeedField === 'title' ? 'feed_title' : 
                         editingFeedField === 'item' ? 'feed_itme' : 'img_source';
      
      const response = await fetch('/api/feeds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingFeedId,
          [updateField]: editingValue
        })
      });
      
      const data = await response.json();
      if (data.data) {
        setFeeds(prev => prev.map(f => 
          f.id === editingFeedId ? data.data as Feed : f
        ));
        setEditingFeedId(null);
        setEditingFeedField(null);
        setEditingValue('');
        setToast({ message: '编辑成功', type: 'success' });
      } else {
        throw new Error(data.error || '编辑失败');
      }
    } catch (error: any) {
      setToast({ message: `编辑失败: ${error.message}`, type: 'error' });
    }
  };
  
  // 取消编辑
  const handleCancelEdit = () => {
    setEditingFeedId(null);
    setEditingFeedField(null);
    setEditingValue('');
  };
  
  // 切换feed状态
  const handleToggleFeedStatus = async (feed: Feed) => {
    try {
      const response = await fetch('/api/feeds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: feed.id, status: !feed.status })
      });
      
      const data = await response.json();
      if (data.data) {
        setFeeds(prev => prev.map(f => 
          f.id === feed.id ? data.data as Feed : f
        ));
        setToast({ message: '状态更新成功', type: 'success' });
      } else {
        throw new Error(data.error || '状态更新失败');
      }
    } catch (error: any) {
      setToast({ message: `状态更新失败: ${error.message}`, type: 'error' });
    }
  };
  
  // 删除feed
  const handleDeleteFeed = async (feed: Feed) => {
    if (confirm('确定要删除该feed吗？')) {
      try {
      const response = await fetch(`/api/feeds?id=${feed.id}`, {
        method: 'DELETE'
      });
      
      const data = await response.json();
      if (data.success) {
        setFeeds(prev => prev.filter(f => f.id !== feed.id));
        setToast({ message: 'Feed删除成功', type: 'success' });
      } else {
        throw new Error(data.error || '删除失败');
      }
    } catch (error: any) {
      setToast({ message: `删除失败: ${error.message}`, type: 'error' });
    }
    }
  };
  
  // 处理场景分类变化
  const handleCategoryChange = async (feed: Feed, newCategoryId: string) => {
    try {
      const response = await fetch('/api/feeds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: feed.id,
          category_id: newCategoryId
        })
      });
      
      const data = await response.json();
      if (data.data) {
        setFeeds(prev => prev.map(f => 
          f.id === feed.id ? data.data as Feed : f
        ));
        fetchData(); // 重新获取数据以更新分组
        setToast({ message: '场景分类更新成功', type: 'success' });
      } else {
        throw new Error(data.error || '场景分类更新失败');
      }
    } catch (error: any) {
      setToast({ message: `场景分类更新失败: ${error.message}`, type: 'error' });
    }
  };
  
  // 处理人物风格标签选择/取消
  const handleStyleTagToggle = async (feed: Feed, tagName: string) => {
    try {
      // 更新本地状态
      const currentTags = selectedStyleTags[feed.id] || [];
      let newTags: string[];
      
      if (currentTags.includes(tagName)) {
        // 取消选择
        newTags = currentTags.filter(tag => tag !== tagName);
      } else {
        // 选择标签
        newTags = [...currentTags, tagName];
      }
      
      // 更新本地状态
      setSelectedStyleTags(prev => ({
        ...prev,
        [feed.id]: newTags
      }));
      
      // 保存到服务器
      const response = await fetch('/api/feeds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: feed.id,
          character_style: JSON.stringify(newTags)
        })
      });
      
      const data = await response.json();
      if (data.data) {
        // 更新feed列表中的数据
        setFeeds(prev => prev.map(f => 
          f.id === feed.id ? { ...f, character_style: JSON.stringify(newTags) } : f
        ));
      } else {
        throw new Error(data.error || '更新人物风格失败');
      }
    } catch (error: any) {
      setToast({ message: `更新人物风格失败: ${error.message}`, type: 'error' });
      // 恢复之前的状态
      fetchData();
    }
  };

  const openPromptModal = (feed: Feed) => {
    setCurrentFeedForPrompt(feed);
    setPromptDraft({
      prompt_top: feed.prompt_top || '',
      prompt_top1: feed.prompt_top1 || '',
      prompt_top2: feed.prompt_top2 || '',
      prompt_bottom: feed.prompt_bottom || '',
      prompt_shoes: feed.prompt_shoes || '',
      prompt_accessories: feed.prompt_accessories || '',
      prompt_scene: feed.prompt_scene || '',
    });
    setSceneDraft(Array.isArray(feed.suitable_scenes) ? feed.suitable_scenes.filter(Boolean) : []);
    setSeasonDraft(Array.isArray(feed.suitable_seasons) ? feed.suitable_seasons.filter(Boolean) : []);
    setAnalyzeForce(false);
    setShowPromptModal(true);
  };

  const handleSavePrompt = async () => {
    if (!currentFeedForPrompt) return;
    try {
      const response = await fetch('/api/feeds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentFeedForPrompt.id,
          prompt_top: promptDraft.prompt_top,
          prompt_top1: promptDraft.prompt_top1,
          prompt_top2: promptDraft.prompt_top2,
          prompt_bottom: promptDraft.prompt_bottom,
          prompt_shoes: promptDraft.prompt_shoes,
          prompt_accessories: promptDraft.prompt_accessories,
          prompt_scene: promptDraft.prompt_scene,
          suitable_scenes: sceneDraft,
          suitable_seasons: seasonDraft,
        }),
      });
      const data = await response.json();
      if (!data.data) throw new Error(data.error || '保存失败');

      setFeeds((prev) => prev.map((f) => (f.id === currentFeedForPrompt.id ? (data.data as Feed) : f)));
      setCurrentFeedForPrompt(data.data as Feed);
      setToast({ message: '保存成功', type: 'success' });
      setShowPromptModal(false);
    } catch (error: any) {
      setToast({ message: `保存失败: ${error.message}`, type: 'error' });
    }
  };

  const handleAnalyzePrompt = async () => {
    if (!currentFeedForPrompt) return;
    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/feeds/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedId: currentFeedForPrompt.id, force: analyzeForce }),
      });
      const data = await response.json();
      if (!data.data) throw new Error(data.error || '分析失败');

      const updated = data.data as Feed;
      setFeeds((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setSelectedStyleTags((prev) => ({
        ...prev,
        [updated.id]: parseStyleTagsFromValue(updated.character_style),
      }));
      setCurrentFeedForPrompt(updated);
      setPromptDraft({
        prompt_top: updated.prompt_top || '',
        prompt_top1: updated.prompt_top1 || '',
        prompt_top2: updated.prompt_top2 || '',
        prompt_bottom: updated.prompt_bottom || '',
        prompt_shoes: updated.prompt_shoes || '',
        prompt_accessories: updated.prompt_accessories || '',
        prompt_scene: updated.prompt_scene || '',
      });
      setSceneDraft(Array.isArray(updated.suitable_scenes) ? updated.suitable_scenes.filter(Boolean) : []);
      setSeasonDraft(Array.isArray(updated.suitable_seasons) ? updated.suitable_seasons.filter(Boolean) : []);
      setToast({ message: '分析完成', type: 'success' });
    } catch (error: any) {
      setToast({ message: `分析失败: ${error.message}`, type: 'error' });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const isFeedAnalyzed = (feed: Feed) =>
    Boolean(
      feed.ai_analyzed_at ||
        feed.prompt_top ||
        feed.prompt_top1 ||
        feed.prompt_top2 ||
        feed.prompt_bottom ||
        feed.prompt_shoes ||
        feed.prompt_accessories ||
        feed.prompt_scene
    );

  const openBatchAnalyzeModal = (category: FeedsCategory) => {
    setBatchCategory(category);
    setBatchForce(false);
    setBatchStarted(false);
    setBatchPaused(false);
    setBatchTotal(0);
    setBatchDone(0);
    setBatchSuccess(0);
    setBatchRunning(0);
    setBatchFailed([]);

    batchQueueRef.current = [];
    batchRunningRef.current = 0;
    batchPausedRef.current = false;
    batchActiveRef.current = false;

    setShowBatchAnalyzeModal(true);
  };

  const analyzeOneFeed = async (feedId: string, force: boolean) => {
    const resp = await fetch('/api/feeds/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feedId, force }),
    });
    const data = await resp.json();
    if (!data?.data) throw new Error(data?.error || `分析失败: HTTP ${resp.status}`);
    return data.data as Feed;
  };

  const pumpBatchQueue = useCallback(() => {
    if (!batchActiveRef.current) return;
    if (batchPausedRef.current) return;

    while (batchRunningRef.current < batchConcurrency && batchQueueRef.current.length > 0) {
      const id = batchQueueRef.current.shift() as string;
      batchRunningRef.current += 1;
      setBatchRunning((v) => v + 1);

      void (async () => {
        try {
          const updated = await analyzeOneFeed(id, batchForce);
          setFeeds((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
          setSelectedStyleTags((prev) => ({
            ...prev,
            [updated.id]: parseStyleTagsFromValue(updated.character_style),
          }));
          setBatchSuccess((v) => v + 1);
        } catch (e: any) {
          const message = e?.message ? String(e.message) : '未知错误';
          setBatchFailed((prev) => [...prev, { id, error: message }]);
        } finally {
          batchRunningRef.current -= 1;
          setBatchRunning((v) => Math.max(0, v - 1));
          setBatchDone((v) => v + 1);

          if (batchActiveRef.current && !batchPausedRef.current) {
            pumpBatchQueue();
          }
        }
      })();
    }
  }, [batchForce, batchConcurrency]);

  const startBatchAnalyze = () => {
    if (!batchCategory) return;

    const currentCategoryFeeds = feeds.filter((f) => f.category_id === batchCategory.id);
    const targets = currentCategoryFeeds.filter((f) => !isFeedAnalyzed(f)).map((f) => f.id);

    if (targets.length === 0) {
      setToast({ message: '当前分类下没有需要分析的图片', type: 'success' });
      return;
    }

    batchQueueRef.current = [...targets];
    batchRunningRef.current = 0;
    batchPausedRef.current = false;
    batchActiveRef.current = true;

    setBatchFailed([]);
    setBatchStarted(true);
    setBatchPaused(false);
    setBatchTotal(targets.length);
    setBatchDone(0);
    setBatchSuccess(0);
    setBatchRunning(0);

    pumpBatchQueue();
  };

  const pauseBatchAnalyze = () => {
    batchPausedRef.current = true;
    setBatchPaused(true);
  };

  const resumeBatchAnalyze = () => {
    if (!batchActiveRef.current) return;
    batchPausedRef.current = false;
    setBatchPaused(false);
    pumpBatchQueue();
  };

  const retryBatchFailed = () => {
    if (!batchCategory) return;
    const ids = batchFailed.map((x) => x.id);
    if (ids.length === 0) return;

    const idSet = new Set(ids);
    const stillNeeded = feeds.filter((f) => idSet.has(f.id) && !isFeedAnalyzed(f)).map((f) => f.id);
    if (stillNeeded.length === 0) {
      setToast({ message: '失败项已无需重试', type: 'success' });
      setBatchFailed([]);
      return;
    }

    batchQueueRef.current = [...stillNeeded, ...batchQueueRef.current];
    setBatchTotal((t) => t + stillNeeded.length);
    setBatchFailed([]);

    if (!batchActiveRef.current) batchActiveRef.current = true;
    if (batchPausedRef.current) return;
    pumpBatchQueue();
  };

  const stopBatchAnalyze = () => {
    batchActiveRef.current = false;
    batchPausedRef.current = false;
    batchQueueRef.current = [];
    batchRunningRef.current = 0;
    setBatchPaused(false);
    setBatchRunning(0);
  };

  const batchCompleted = batchStarted && batchTotal > 0 && batchDone >= batchTotal && batchRunning === 0;
  
  return (
    <div className="p-6 bg-gradient-to-b from-gray-900 to-gray-800 min-h-screen">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-white">Feeds管理</h1>
        <div className="flex gap-4">
          <button 
            onClick={() => setShowAddCategoryModal(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-md transition-colors shadow-lg hover:shadow-blue-600/25"
          >
            新增场景分类
          </button>
          <button 
            onClick={() => setShowUploadModal(true)}
            className="bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-md transition-colors shadow-lg hover:shadow-green-600/25"
          >
            上传图片
          </button>
        </div>
      </div>
      
      {loading ? (
        <div className="text-center py-10 text-white">加载中...</div>
      ) : (
        <div className="space-y-2">
          {/* Feed列表 */}
          {categories.map(category => {
            const categoryFeeds = feedsByCategory[category.id] || [];
            const isExpanded = expandedCategories[category.id];
            return (
              <div 
                key={category.id} 
                className="bg-gray-800/95 rounded-lg shadow-lg overflow-hidden border border-gray-700"
                data-id={category.id}
                data-type="category"
              >
                {/* 分类标题栏 */}
                <div 
                  className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-gray-750 transition-colors"
                  onClick={() => handleToggleCategory(category.id, isExpanded)}
                >
                  <div className="flex items-center gap-3">
                    {/* 展开/折叠图标 */}
                    <svg 
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${expandedCategories[category.id] ? 'transform rotate-90' : ''}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                    <h2 className="text-lg font-semibold text-white">{category.feed_name}</h2>
                    <span className="px-2 py-0.5 bg-gray-700 text-gray-300 text-xs rounded-full">{categoryFeeds.length} 个图片</span>
                  </div>
			                  <div className="flex gap-3 items-center">
			                    <div
			                      onClick={(e) => e.stopPropagation()}
			                      className="focus:outline-none"
			                    >
			                      <Switch
			                        checked={category.scene_status}
			                        onChange={() => {
			                          handleToggleCategoryStatus(category);
			                        }}
			                      />
			                    </div>
                        {(sortIssuesByCategory[category.id]?.hasDuplicates || sortIssuesByCategory[category.id]?.hasInvalid) && (
                          <>
                            <span
                              onClick={(e) => e.stopPropagation()}
                              className="px-2 py-0.5 bg-amber-900/40 text-amber-300 text-xs rounded-full border border-amber-800"
                              title="该分类下存在重复或缺失/非法的排序号"
                            >
                              排序异常
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleFixSortNumbers(category.id);
                              }}
                              disabled={isFixingSortNumbers}
                              className={`text-amber-300 hover:text-amber-200 transition-colors text-sm font-medium ${isFixingSortNumbers ? 'opacity-50 cursor-not-allowed' : ''}`}
                              title="将该分类下的图片排序号修复为从 1 开始的连续唯一值"
                            >
                              {isFixingSortNumbers ? '修复中...' : '修复排序号'}
                            </button>
                          </>
                        )}
		                    <button
		                      onClick={(e) => {
		                        e.stopPropagation();
		                        openBatchAnalyzeModal(category);
		                      }}
	                      className="text-cyan-400 hover:text-cyan-300 transition-colors text-sm font-medium"
	                    >
	                      批量AI分析
	                    </button>
	                    <button 
	                      onClick={(e) => {
	                        e.stopPropagation();
	                        setEditingCategory(category);
                        setEditingCategoryName(category.feed_name);
                        setShowEditCategoryModal(true);
                      }}
                      className="text-blue-400 hover:text-blue-300 transition-colors text-sm font-medium"
                    >
                      修改
                    </button>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCategory(category);
                      }}
                      className="text-red-400 hover:text-red-300 transition-colors text-sm font-medium"
                    >
                      删除
                    </button>
                  </div>
                </div>
                
                {/* 分类内容 - 可折叠 */}
                {expandedCategories[category.id] && (
                  <div className="overflow-x-auto p-0 m-0">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-gray-850">
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-300 uppercase tracking-wider border-b border-gray-700">场景类别</th>
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-300 uppercase tracking-wider border-b border-gray-700">商品图</th>
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-300 uppercase tracking-wider border-b border-gray-700">标题</th>
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-300 uppercase tracking-wider border-b border-gray-700">单品</th>
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-300 uppercase tracking-wider border-b border-gray-700">人物风格</th>
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-300 uppercase tracking-wider border-b border-gray-700">图片来源</th>
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-300 uppercase tracking-wider border-b border-gray-700">上架状态</th>
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-300 uppercase tracking-wider border-b border-gray-700">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-700">
                        {/* 使用传统方式渲染feed列表，配合图片懒加载 */}
                        {categoryFeeds.map((feed, index) => {
                          // 计算当前行的拖拽状态类
                          const dragClasses = [];
                          if (isReordering) dragClasses.push('opacity-70');
                          if (draggedItem?.id === feed.id) dragClasses.push('opacity-50', 'border-2', 'border-blue-500', 'shadow-lg', 'shadow-blue-500/20', 'transform', 'scale-102', 'z-10');
                          if (dragOverItem?.id === feed.id) {
                            dragClasses.push('bg-blue-900/30', 'transform', 'scale-101', 'shadow-inner', 'shadow-blue-500/20', 'border-2', 'border-blue-500');
                            if (dragOverPosition === 'before') dragClasses.push('mb-3');
                            if (dragOverPosition === 'after') dragClasses.push('mt-3');
                          }
                          
                          // 返回包含指示器和feed行的数组
                          return [
                            // 拖放位置指示器 - 上方
                            dragOverItem?.id === feed.id && dragOverPosition === 'before' && draggedItem?.id !== feed.id && (
                              <tr key={`${feed.id}-before`} className="h-3 transition-all duration-300">
                                <td colSpan={8}>
                                  <div className="h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent rounded-full transition-all duration-200 transform scale-x-100 shadow-lg shadow-blue-500/60"></div>
                                </td>
                              </tr>
                            ),
                            
                            // Feed行
                            <tr 
                              key={feed.id}
                              className={`bg-gray-900 hover:bg-gray-850 transition-all duration-300 cursor-move ${dragClasses.join(' ')} hover:-translate-y-0.5`}
                              draggable
                              onDragStart={(e) => handleFeedDragStart(e, feed)}
                              onDragOver={handleFeedDragOver}
                              onDragEnter={(e) => handleFeedDragEnter(e, feed)}
                              onDragLeave={handleFeedDragLeave}
                              onDragEnd={handleFeedDragEnd}
                              onDrop={(e) => handleFeedDrop(e, feed)}
                              data-id={feed.id}
                              data-type="feed"
                            >
                            {/* 场景类别 */}
                            <td className="px-2 py-2 whitespace-nowrap">
                              <select
                                value={feed.category_id}
                                onChange={(e) => handleCategoryChange(feed, e.target.value)}
                                className="bg-gray-800 text-white border border-gray-700 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              >
                                {categories.map(category => (
                                  <option key={category.id} value={category.id}>
                                    {category.feed_name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            
                            {/* 商品图 */}
                            <td className="px-2 py-2 whitespace-nowrap">
                              {feed.img_url && (
                                <LazyImage
                                  src={feed.img_url}
                                  alt={feed.feed_title || '商品图'}
                                  className="w-14 h-20 object-cover rounded border border-gray-700 shadow-sm cursor-pointer hover:opacity-90 transition-opacity"
                                  onClick={() => {
                                    setPreviewImageUrl(feed.img_url);
                                    setShowImagePreview(true);
                                  }}
                                />
                              )}
                            </td>
                            
                            {/* 标题（双击编辑） */}
                            <td className="px-2 py-2">
                              {editingFeedId === feed.id && editingFeedField === 'title' ? (
                                <div className="flex gap-2">
                                  <input 
                                    type="text" 
                                    value={editingValue} 
                                    onChange={handleEditInputChange}
                                    onBlur={handleSaveEdit}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
                                    className="border border-gray-600 p-1.5 rounded bg-gray-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1"
                                    autoFocus
                                  />
                                  <button onClick={handleSaveEdit} className="text-green-400 hover:text-green-300 transition-colors">保存</button>
                                  <button onClick={handleCancelEdit} className="text-gray-400 hover:text-gray-300 transition-colors">取消</button>
                                </div>
                              ) : (
                                <span 
                                  onDoubleClick={() => handleDoubleClick(feed, 'title')}
                                  className="cursor-pointer hover:underline text-white text-sm font-medium line-clamp-3"
                                  style={{ 
                                    display: '-webkit-box',
                                    WebkitLineClamp: '3',
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    wordWrap: 'break-word',
                                    lineHeight: '1.3',
                                    maxHeight: '3.9em',
                                    minHeight: '1.3em',
                                    padding: '0.2em 0'
                                  }}
                                >
                                  {feed.feed_title || ''}
                                </span>
                              )}
                            </td>
                            
                            {/* 单品（双击编辑） */}
                            <td className="px-2 py-2">
                              {editingFeedId === feed.id && editingFeedField === 'item' ? (
                                <div className="flex gap-2">
                                  <input 
                                    type="text" 
                                    value={editingValue} 
                                    onChange={handleEditInputChange}
                                    onBlur={handleSaveEdit}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
                                    className="border border-gray-600 p-1.5 rounded bg-gray-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1"
                                    autoFocus
                                  />
                                  <button onClick={handleSaveEdit} className="text-green-400 hover:text-green-300 transition-colors">保存</button>
                                  <button onClick={handleCancelEdit} className="text-gray-400 hover:text-gray-300 transition-colors">取消</button>
                                </div>
                              ) : (
                                <span 
                                  onDoubleClick={() => handleDoubleClick(feed, 'item')}
                                  className="cursor-pointer hover:underline text-white text-sm line-clamp-3"
                                  style={{ 
                                    display: '-webkit-box',
                                    WebkitLineClamp: '3',
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    wordWrap: 'break-word',
                                    lineHeight: '1.4',
                                    maxHeight: '4.2em',
                                    minHeight: '1.4em',
                                    padding: '0.25em 0'
                                  }}
                                >
                                  {feed.feed_itme || ''}
                                </span>
                              )}
                            </td>
                            
                            {/* 人物风格 */}
                            <td className="px-2 py-2">
                              <div 
                                className="block min-h-[2rem] p-1 rounded-md hover:bg-gray-800/50 transition-colors cursor-pointer"
                                onClick={() => {
                                  setCurrentFeedForStyle(feed);
                                  setShowStyleModal(true);
                                }}
                              >
                                {selectedStyleTags[feed.id]?.length > 0 ? (
                                  selectedStyleTags[feed.id]?.map(tagName => {
                                    const tag = characterStyleTags.find(t => t.name === tagName);
                                    return (
                                      <div
                                        key={tagName}
                                        className="mb-2"
                                      >
                                        <span
                                          className="px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200 ring-2 ring-white/50 inline-block"
                                          style={{
                                            backgroundColor: tag?.color || '#9CA3AF',
                                            color: '#FFFFFF',
                                            lineHeight: '1.4'
                                          }}
                                        >
                                          {tagName}
                                        </span>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <span className="text-sm text-gray-400 italic">点击选择人物风格</span>
                                )}
                              </div>
                            </td>
                            
                            {/* 图片来源（双击编辑） */}
                            <td className="px-2 py-2">
                              {editingFeedId === feed.id && editingFeedField === 'source' ? (
                                <div className="flex gap-2">
                                  <input 
                                    type="text" 
                                    value={editingValue} 
                                    onChange={handleEditInputChange}
                                    onBlur={handleSaveEdit}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
                                    className="border border-gray-600 p-1.5 rounded bg-gray-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1"
                                    autoFocus
                                  />
                                  <button onClick={handleSaveEdit} className="text-green-400 hover:text-green-300 transition-colors">保存</button>
                                  <button onClick={handleCancelEdit} className="text-gray-400 hover:text-gray-300 transition-colors">取消</button>
                                </div>
                              ) : (
                                <span 
                                  onDoubleClick={() => handleDoubleClick(feed, 'source')}
                                  className="cursor-pointer hover:underline text-white text-sm line-clamp-3"
                                  style={{ 
                                    display: '-webkit-box',
                                    WebkitLineClamp: '3',
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    wordWrap: 'break-word',
                                    lineHeight: '1.4',
                                    maxHeight: '4.2em',
                                    minHeight: '1.4em',
                                    padding: '0.25em 0'
                                  }}
                                >
                                  {feed.img_source || ''}
                                </span>
                              )}
                            </td>
                            
                            {/* 上架状态 */}
                            <td className="px-2 py-2 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <button 
                                  onClick={() => handleToggleFeedStatus(feed)}
                                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${feed.status ? 'bg-green-800 text-green-200 hover:bg-green-700' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                                >
                                  {feed.status ? '已上架' : '未上架'}
                                </button>
                                {(feed.ai_analyzed_at ||
                                  feed.prompt_top ||
                                  feed.prompt_top1 ||
                                  feed.prompt_top2 ||
                                  feed.prompt_bottom ||
                                  feed.prompt_shoes ||
                                  feed.prompt_accessories ||
                                  feed.prompt_scene) && (
                                  <span
                                    title={feed.ai_analyzed_at ? `分析时间: ${feed.ai_analyzed_at}` : '已填写提示词'}
                                    className="px-2 py-1 rounded-full text-xs font-semibold bg-blue-900/60 text-blue-200 border border-blue-700"
                                  >
                                    已分析
                                  </span>
                                )}
                              </div>
                            </td>
                            
                            {/* 操作 */}
                            <td className="px-2 py-2 whitespace-nowrap">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openPromptModal(feed);
                                }}
                                className="text-blue-400 hover:text-blue-300 transition-colors text-sm font-medium mr-3"
                              >
                                提示词
                              </button>
                              <button 
                                onClick={() => handleDeleteFeed(feed)}
                                className="text-red-400 hover:text-red-300 transition-colors text-sm font-medium"
                              >
                                删除
                              </button>
                            </td>
                          </tr>,
                          
                          // 拖放位置指示器 - 下方
                          dragOverItem?.id === feed.id && dragOverPosition === 'after' && draggedItem?.id !== feed.id && (
                            <tr key={`${feed.id}-after`} className="h-3 transition-all duration-300">
                              <td colSpan={8}>
                                <div className="h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent rounded-full transition-all duration-200 transform scale-x-100 shadow-lg shadow-blue-500/60"></div>
                              </td>
                            </tr>
                          )
                        ];
                      })}
                      
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      
      {/* 新增场景分类模态框 */}
      {showAddCategoryModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800/95 text-white rounded-xl p-6 w-full max-w-md border border-gray-700 shadow-2xl transform transition-all duration-300 scale-100 opacity-100">
            <h3 className="text-lg font-semibold mb-4 text-white">新增场景分类</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">场景分类名称</label>
                <input 
                  type="text" 
                  value={newCategoryName} 
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  placeholder="请输入场景分类名称"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  onClick={() => setShowAddCategoryModal(false)}
                  className="px-4 py-2 border border-gray-700 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition-colors shadow-md hover:shadow-gray-700/30"
                >
                  取消
                </button>
                <button 
                  onClick={handleAddCategory}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-500 transition-colors shadow-md hover:shadow-blue-600/30"
                >
                  确定
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* 编辑场景分类模态框 */}
      {showEditCategoryModal && editingCategory && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800/95 text-white rounded-xl p-6 w-full max-w-md border border-gray-700 shadow-2xl transform transition-all duration-300 scale-100 opacity-100">
            <h3 className="text-lg font-semibold mb-4 text-white">编辑场景分类</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">场景分类名称</label>
                <input 
                  type="text" 
                  value={editingCategoryName} 
                  onChange={(e) => setEditingCategoryName(e.target.value)}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  placeholder="请输入场景分类名称"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  onClick={() => setShowEditCategoryModal(false)}
                  className="px-4 py-2 border border-gray-700 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition-colors shadow-md hover:shadow-gray-700/30"
                >
                  取消
                </button>
                <button 
                  onClick={handleEditCategory}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-500 transition-colors shadow-md hover:shadow-blue-600/30"
                >
                  确定
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 提示词/季节模态框 */}
	      {showPromptModal && currentFeedForPrompt && (
	        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
	          <div className="bg-gray-800/95 text-white rounded-xl p-6 w-full max-w-2xl border border-gray-700 shadow-2xl max-h-[calc(100vh-2rem)] overflow-y-auto overscroll-contain">
	            <div className="flex items-start justify-between gap-4 mb-4">
	              <div>
	                <h3 className="text-lg font-semibold text-white">提示词与季节</h3>
                <div className="text-xs text-gray-400 mt-1">
                  {currentFeedForPrompt.ai_analyzed_at ? `上次分析: ${currentFeedForPrompt.ai_analyzed_at}` : '未分析'}
                </div>
              </div>
              <button
                onClick={() => setShowPromptModal(false)}
                className="text-gray-400 hover:text-gray-200 transition-colors"
              >
                关闭
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">上装总述（完整句）</label>
                <textarea
                  value={promptDraft.prompt_top}
                  onChange={(e) => setPromptDraft((p) => ({ ...p, prompt_top: e.target.value }))}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all min-h-[70px]"
                  placeholder="上半身穿搭总述，兼容旧字段"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">外套（完整句）</label>
                <textarea
                  value={promptDraft.prompt_top1}
                  onChange={(e) => setPromptDraft((p) => ({ ...p, prompt_top1: e.target.value }))}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all min-h-[70px]"
                  placeholder="穿在最外层、承担轮廓和覆盖作用的上半身单品；没有则留空"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">内搭（完整句）</label>
                <textarea
                  value={promptDraft.prompt_top2}
                  onChange={(e) => setPromptDraft((p) => ({ ...p, prompt_top2: e.target.value }))}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all min-h-[70px]"
                  placeholder="穿在外套里面或单独作为贴身/主上装的单品；没有则留空"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">下装（完整句）</label>
                <textarea
                  value={promptDraft.prompt_bottom}
                  onChange={(e) => setPromptDraft((p) => ({ ...p, prompt_bottom: e.target.value }))}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all min-h-[70px]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">鞋子（完整句）</label>
                <textarea
                  value={promptDraft.prompt_shoes}
                  onChange={(e) => setPromptDraft((p) => ({ ...p, prompt_shoes: e.target.value }))}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all min-h-[70px]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">配饰（完整句）</label>
                <textarea
                  value={promptDraft.prompt_accessories}
                  onChange={(e) => setPromptDraft((p) => ({ ...p, prompt_accessories: e.target.value }))}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all min-h-[70px]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">场景（完整句）</label>
                <textarea
                  value={promptDraft.prompt_scene}
                  onChange={(e) => setPromptDraft((p) => ({ ...p, prompt_scene: e.target.value }))}
                  className="w-full border border-gray-700 bg-gray-900 text-white p-2.5 rounded-md placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all min-h-[70px]"
                />
              </div>

	              <div>
	                <label className="block text-sm font-medium text-gray-300 mb-2">适合场景（可多选）</label>
	                <div className="flex flex-wrap gap-3">
	                  {sceneOptions.map((s) => {
	                    const checked = sceneDraft.includes(s);
	                    return (
	                      <label key={s} className="inline-flex items-center gap-2 text-sm text-gray-200">
	                        <input
	                          type="checkbox"
	                          checked={checked}
	                          onChange={() => {
	                            setSceneDraft((prev) => (checked ? prev.filter((x) => x !== s) : [...prev, s]));
	                          }}
	                          className="h-4 w-4 accent-blue-500"
	                        />
	                        {s}
	                      </label>
	                    );
	                  })}
	                </div>
	              </div>

	              <div>
	                <label className="block text-sm font-medium text-gray-300 mb-2">适合季节（可多选）</label>
	                <div className="flex flex-wrap gap-3">
	                  {seasonOptions.map((s) => {
                    const checked = seasonDraft.includes(s);
                    return (
                      <label key={s} className="inline-flex items-center gap-2 text-sm text-gray-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSeasonDraft((prev) => (checked ? prev.filter((x) => x !== s) : [...prev, s]));
                          }}
                          className="h-4 w-4 accent-blue-500"
                        />
                        {s}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 mt-1">
                <input
                  id="analyze-force"
                  type="checkbox"
                  checked={analyzeForce}
                  onChange={(e) => setAnalyzeForce(e.target.checked)}
                  className="h-4 w-4 accent-blue-500"
                />
                <label htmlFor="analyze-force" className="text-sm text-gray-300">
                  分析时覆盖已填写字段
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-5">
              <button
                onClick={handleAnalyzePrompt}
                disabled={isAnalyzing}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-500 disabled:opacity-60 transition-colors shadow-md"
              >
                {isAnalyzing ? '分析中...' : 'AI 分析'}
              </button>
              <button
                onClick={handleSavePrompt}
                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-500 transition-colors shadow-md"
              >
                保存
              </button>
            </div>
	          </div>
	        </div>
	      )}

	      {/* 批量AI分析模态框（仅当前分类） */}
	      {showBatchAnalyzeModal && batchCategory && (
	        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
	          <div className="bg-gray-800/95 text-white rounded-xl p-6 w-full max-w-lg border border-gray-700 shadow-2xl max-h-[calc(100vh-2rem)] overflow-y-auto overscroll-contain">
              {(() => {
                const completed = batchCompleted;
                const statusText = completed ? '已完成' : batchPaused ? '已暂停' : batchStarted ? '进行中' : '未开始';
                const statusClass = completed
                  ? 'bg-green-900/60 text-green-200 border-green-700'
                  : batchPaused
                    ? 'bg-amber-900/60 text-amber-200 border-amber-700'
                    : batchStarted
                      ? 'bg-blue-900/60 text-blue-200 border-blue-700'
                      : 'bg-gray-900/60 text-gray-200 border-gray-700';
                return (
                  <div className="flex items-center justify-between mb-4">
                    <div className="text-sm text-gray-200">
                      进度：{batchDone}/{batchTotal}，成功 {batchSuccess}，失败 {batchFailed.length}
                    </div>
                    <span className={`px-2 py-1 rounded-full text-xs font-semibold border ${statusClass}`}>{statusText}</span>
                  </div>
                );
              })()}

	            <div className="flex items-start justify-between gap-4 mb-4">
	              <div>
	                <h3 className="text-lg font-semibold text-white">批量AI分析</h3>
	                <div className="text-xs text-gray-400 mt-1">当前分类：{batchCategory.feed_name}</div>
	              </div>
	              <button
	                onClick={() => {
	                  stopBatchAnalyze();
	                  setShowBatchAnalyzeModal(false);
	                }}
	                className="text-gray-400 hover:text-gray-200 transition-colors"
	              >
	                关闭
	              </button>
	            </div>

	            <div className="space-y-3">

	              <div className="flex items-center gap-2">
	                <input
	                  id="batch-force"
	                  type="checkbox"
	                  checked={batchForce}
	                  onChange={(e) => setBatchForce(e.target.checked)}
	                  className="h-4 w-4 accent-blue-500"
	                  disabled={batchStarted && !batchPaused}
	                />
	                <label htmlFor="batch-force" className="text-sm text-gray-300">
	                  分析时覆盖已填写字段
	                </label>
	              </div>

	              <div className="text-xs text-gray-400">
	                并发数：{batchConcurrency}（自动跳过已分析图片）
	              </div>

	              {batchFailed.length > 0 && (
	                <div className="bg-gray-900/60 border border-gray-700 rounded-md p-3 max-h-40 overflow-auto">
	                  <div className="text-sm font-semibold text-red-300 mb-2">失败列表（最多展示前20条）</div>
	                  {batchFailed.slice(0, 20).map((f) => (
	                    <div key={f.id} className="text-xs text-gray-300">
	                      {f.id}: {f.error}
	                    </div>
	                  ))}
	                </div>
	              )}
	            </div>

	            <div className="flex justify-end gap-3 pt-5">
	              {batchCompleted ? (
	                <>
	                  <button
	                    onClick={() => {
	                      stopBatchAnalyze();
	                      setShowBatchAnalyzeModal(false);
	                    }}
	                    className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-500 transition-colors shadow-md"
	                  >
	                    完成
	                  </button>
	                  <button
	                    disabled
	                    className="px-4 py-2 bg-gray-700 text-white rounded-md opacity-60 shadow-md"
	                  >
	                    暂停
	                  </button>
	                </>
	              ) : !batchStarted ? (
	                <button
	                  onClick={startBatchAnalyze}
	                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-500 transition-colors shadow-md"
	                >
	                  开始
	                </button>
	              ) : batchPaused ? (
	                <button
	                  onClick={resumeBatchAnalyze}
	                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-500 transition-colors shadow-md"
	                >
	                  继续
	                </button>
	              ) : (
	                <button
	                  onClick={pauseBatchAnalyze}
	                  className="px-4 py-2 bg-gray-700 text-white rounded-md hover:bg-gray-600 transition-colors shadow-md"
	                >
	                  暂停
	                </button>
	              )}

	              <button
	                onClick={retryBatchFailed}
	                disabled={batchFailed.length === 0 || (batchStarted && !batchPaused && batchRunning > 0)}
	                className="px-4 py-2 bg-amber-600 text-white rounded-md hover:bg-amber-500 disabled:opacity-60 transition-colors shadow-md"
	              >
	                补试
	              </button>
	            </div>
	          </div>
	        </div>
	      )}
      
      {/* 图片上传模态框 */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800/95 text-white rounded-xl p-6 w-full max-w-md border border-gray-700 shadow-2xl transform transition-all duration-300 scale-100 opacity-100">
            <h3 className="text-lg font-semibold mb-4 text-white">上传图片</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">选择场景分类</label>
                <CustomSelect 
                  options={categories.map(cat => ({ value: cat.id, label: cat.feed_name }))}
                  value={selectedCategoryId}
                  onChange={setSelectedCategoryId}
                  placeholder="请选择场景分类"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">选择图片</label>
                <input 
                  type="file" 
                  multiple
                  accept="image/*"
                  onChange={handleFileSelect}
                  className="w-full text-white file:bg-gray-900 file:text-white file:border-0 file:px-3 file:py-2 file:rounded-md file:cursor-pointer hover:file:bg-gray-800 transition-all"
                />
              </div>
              {/* 显示已选择的文件 */}
              {(selectedFiles.length > 0 || uploadTasks.length > 0) && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-medium text-gray-300">
                      {selectedFiles.length > 0 ? '已选择图片' : '上传任务'}
                    </h4>
                    {uploadTasks.length > 0 && uploadTasks.some(task => task.status === 'failed') && (
                      <button
                        onClick={retryAllFailedTasks}
                        disabled={isUploading && uploadQueueActive}
                        className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                      >
                        重试所有失败
                      </button>
                    )}
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto bg-gray-900 p-2.5 rounded-md border border-gray-700 shadow-inner">
                    {/* 显示待上传的文件 */}
                    {selectedFiles.length > 0 && selectedFiles.map(file => (
                      <div key={file.name} className="flex items-center justify-between">
                        <span className="text-sm text-white truncate max-w-[180px]">{file.name}</span>
                        <span className="text-xs text-gray-500">待上传</span>
                      </div>
                    ))}
                    
                    {/* 显示上传任务 */}
                    {uploadTasks.map(task => (
                      <div key={task.id} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-white truncate max-w-[180px]">{task.file.name}</span>
                          <div className="flex items-center gap-2">
                            {/* 状态指示器 */}
                            {task.status === 'pending' && (
                              <span className="text-xs text-yellow-400">等待中</span>
                            )}
                            {task.status === 'uploading' && (
                              <span className="text-xs text-blue-400">上传中</span>
                            )}
                            {task.status === 'success' && (
                              <span className="text-xs text-green-400">成功</span>
                            )}
                            {task.status === 'failed' && (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-red-400">失败</span>
                                <button
                                  onClick={() => retryUploadTask(task.id)}
                                  disabled={isUploading && uploadQueueActive}
                                  className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                                  title="重试此文件"
                                >
                                  重试
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* 进度条 */}
                        <div className="flex items-center gap-2">
                          <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                            <div 
                              className={`h-2 rounded-full transition-all duration-300 ease-out ${task.status === 'success' ? 'bg-green-600' : task.status === 'failed' ? 'bg-red-600' : 'bg-blue-600'}`}
                              style={{ width: `${task.progress}%` }}
                            ></div>
                          </div>
                          <span className="text-xs text-gray-400 min-w-[35px] text-right">{task.progress}%</span>
                        </div>
                        
                        {/* 错误信息 */}
                        {task.error && (
                          <div className="text-xs text-red-400 pl-2 pt-1">
                            {task.error}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  onClick={() => {
                    // 停止上传队列
                    setUploadQueueActive(false);
                    
                    // 清空所有相关状态
                    setShowUploadModal(false);
                    setSelectedFiles([]);
                    setSelectedCategoryId('');
                    setUploadTasks([]);
                    setUploadProgress({});
                    setIsUploading(false);
                  }}
                  className="px-4 py-2 border border-gray-700 bg-gray-900 text-white rounded-md hover:bg-gray-800 transition-colors shadow-md hover:shadow-gray-700/30"
                >
                  取消
                </button>
                <button 
                  onClick={handleUpload}
                  disabled={isUploading || selectedFiles.length === 0}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-500 transition-colors shadow-md hover:shadow-blue-600/30"
                >
                  {isUploading ? '上传中...' : '确定'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* 人物风格选择模态窗 */}
      {showStyleModal && currentFeedForStyle && (
        <div 
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn"
          onClick={() => setShowStyleModal(false)}
        >
          <div 
            className="bg-gray-800/95 text-white rounded-xl p-6 w-full max-w-md border border-gray-700 shadow-2xl transform transition-all duration-300 scale-100 opacity-100 animate-slideUp"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 模态窗标题 */}
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-white">选择人物风格</h3>
              <button 
                onClick={() => setShowStyleModal(false)}
                className="text-gray-400 hover:text-white transition-colors"
                aria-label="关闭"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            {/* 已选中标签预览 */}
            <div className="mb-4">
              <h4 className="text-sm font-medium text-gray-300 mb-2">已选中风格</h4>
              <div className="flex flex-wrap gap-2">
                {selectedStyleTags[currentFeedForStyle.id]?.length > 0 ? (
                  selectedStyleTags[currentFeedForStyle.id]?.map(tagName => {
                    const tag = characterStyleTags.find(t => t.name === tagName);
                    return (
                      <span
                      key={tagName}
                      className="px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: tag?.color || '#9CA3AF',
                        color: '#FFFFFF',
                        lineHeight: '1.4'
                      }}
                      onClick={() => {
                        handleStyleTagToggle(currentFeedForStyle!, tagName);
                      }}
                    >
                      {tagName}
                    </span>
                    );
                  })
                ) : (
                  <span className="text-sm text-gray-400 italic">暂无选中风格</span>
                )}
              </div>
            </div>
            
            {/* 可选标签列表 */}
            <div>
              <h4 className="text-sm font-medium text-gray-300 mb-3">可选风格</h4>
              <div className="grid grid-cols-2 gap-2">
                {characterStyleTags.filter(tag => !selectedStyleTags[currentFeedForStyle.id]?.includes(tag.name)).map(tag => (
                  <button
                    key={tag.id}
                    onClick={() => {
                      handleStyleTagToggle(currentFeedForStyle!, tag.name);
                    }}
                    className="px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 hover:opacity-100 opacity-90 hover:scale-105"
                    style={{
                      backgroundColor: tag.color,
                      color: '#FFFFFF'
                    }}
                  >
                    {tag.name}
                  </button>
                ))}
              </div>
            </div>
            
            {/* 空状态 */}
            {characterStyleTags.filter(tag => !selectedStyleTags[currentFeedForStyle.id]?.includes(tag.name)).length === 0 && (
              <div className="mt-6 text-center text-gray-400">
                <p>已选择所有可用风格</p>
              </div>
            )}
            
            {/* 关闭按钮 */}
            <div className="mt-6 flex justify-end">
              <button 
                onClick={() => setShowStyleModal(false)}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-md transition-colors shadow-md hover:shadow-gray-700/30"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 图片预览模态框 */}
      {showImagePreview && previewImageUrl && (
        <div 
          className="fixed inset-0 bg-black/90 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn"
          onClick={() => setShowImagePreview(false)}
        >
          <div 
            className="relative max-w-4xl max-h-[90vh] animate-slideUp"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 关闭按钮 */}
            <button 
              onClick={() => setShowImagePreview(false)}
              className="absolute top-4 right-4 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full transition-all duration-200"
              aria-label="关闭"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            
            {/* 预览图片 */}
            <img 
              src={previewImageUrl} 
              alt="预览图" 
              className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
            />
          </div>
        </div>
      )}
      
      {/* 通知组件 */}
      <ToastNotification 
        toast={toast} 
        onClose={() => setToast(null)} 
      />
      
      {/* 添加CSS动画 */}
      <style jsx global>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        .animate-fadeIn {
          animation: fadeIn 0.2s ease-out;
        }
        
        .animate-slideUp {
          animation: slideUp 0.3s ease-out;
        }
      `}</style>
    </div>
  );
}
