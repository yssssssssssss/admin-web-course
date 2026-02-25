"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { HomeConfig, BrandItem, StudentItem, PhotoSlide, CuratorButton } from "@/types/home";
import { defaultHomeConfig } from "@/types/home";

type UploadTarget =
  | { type: "hero" }
  | { type: "student"; index: number }
  | { type: "slide"; index: number };

type CaseSearchItem = {
  id: string;
  title: string;
  content: string;
  images: string[];
  user_name: string;
  user_avatar: string;
};

type OnshowCourseOption = {
  course_id: string;
  title: string;
  description: string;
  cover_image: string | null;
};

const normalizeCaseSearchItems = (data: unknown): CaseSearchItem[] => {
  if (!Array.isArray(data)) return [];
  return data
    .filter((row): row is Record<string, unknown> => !!row && typeof row === "object")
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      title: typeof row.title === "string" ? row.title : "",
      content: typeof row.content === "string" ? row.content : "",
      images: Array.isArray(row.images) ? row.images.filter((x): x is string => typeof x === "string" && x.length > 0) : [],
      user_name: typeof row.user_name === "string" ? row.user_name : "",
      user_avatar: typeof row.user_avatar === "string" ? row.user_avatar : "",
    }))
    .filter((item) => item.id);
};

const curatorOrder: CuratorButton["platform"][] = ["weixin", "xiaohongshu", "shipinhao", "douyin", "weibo"];

const normalizeCurators = (curators: CuratorButton[]) => {
  const wanted: CuratorButton[] = [
    { id: "curator-btn-wechat", platform: "weixin", name: "微信", handle: "", url: "", enabled: true },
    { id: "curator-btn-xiaohongshu", platform: "xiaohongshu", name: "小红书", handle: "", url: "", enabled: true },
    { id: "curator-btn-video", platform: "shipinhao", name: "视频号", handle: "", url: "", enabled: true },
    { id: "curator-btn-douyin", platform: "douyin", name: "抖音", handle: "", url: "", enabled: true },
    { id: "curator-btn-weibo", platform: "weibo", name: "微博", handle: "", url: "", enabled: true },
  ];
  const alias: Record<string, CuratorButton["platform"]> = {
    wechat: "weixin",
    wx: "weixin",
    xhs: "xiaohongshu",
    redbook: "xiaohongshu",
    video: "shipinhao",
    videohao: "shipinhao",
  };
  const map: Record<string, CuratorButton> = {};
  (Array.isArray(curators) ? curators : []).forEach((c) => {
    if (!c || typeof c.platform !== "string") return;
    const p = (c.platform || "").toLowerCase();
    const key = alias[p] || (p as CuratorButton["platform"]);
    const safe: CuratorButton = {
      id: c.id || "",
      platform: key,
      name: typeof c.name === "string" ? c.name : "",
      handle: typeof c.handle === "string" ? c.handle : "",
      url: typeof c.url === "string" ? c.url : "",
      enabled: typeof c.enabled === "boolean" ? c.enabled : true,
    };
    map[key] = safe;
  });
  wanted.forEach((w) => {
    if (!map[w.platform]) {
      map[w.platform] = w;
    } else {
      map[w.platform] = {
        ...w,
        ...map[w.platform],
        id: w.id,
        platform: w.platform,
        enabled: typeof map[w.platform].enabled === "boolean" ? map[w.platform].enabled : true,
      };
    }
  });
  return curatorOrder.map((p) => map[p]);
};

const ensureDefaults = (incoming: HomeConfig): HomeConfig => ({
  hero: {
    backgroundImage: incoming.hero?.backgroundImage || "",
    titles: Array.isArray(incoming.hero?.titles) && incoming.hero.titles.length ? incoming.hero.titles : [""],
    description: incoming.hero?.description || "",
    chips: Array.isArray(incoming.hero?.chips) ? incoming.hero.chips : [],
    chipText: incoming.hero?.chipText || "",
    buttonText: incoming.hero?.buttonText || "",
    buttonLink: incoming.hero?.buttonLink || "",
  },
  brands: { items: Array.isArray(incoming.brands?.items) ? incoming.brands.items : [] },
  students: { items: Array.isArray(incoming.students?.items) ? incoming.students.items : [] },
  photoWall: { slides: Array.isArray(incoming.photoWall?.slides) ? incoming.photoWall.slides : [] },
  curators: { buttons: Array.isArray(incoming.curators?.buttons) ? incoming.curators.buttons : [] },
  breakCycle: { items: Array.isArray(incoming.breakCycle?.items) ? incoming.breakCycle.items : [] },
  designedFor: { items: Array.isArray(incoming.designedFor?.items) ? incoming.designedFor.items : [] },
  versionId: incoming.versionId,
  created_at: incoming.created_at,
  updated_at: incoming.updated_at,
});

const genId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

const debounce = <T extends (...args: unknown[]) => void>(func: T, wait: number) => {
  let timeout: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

export function HomeConfigClient() {
  const [config, setConfig] = useState<HomeConfig>(ensureDefaults(defaultHomeConfig));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<UploadTarget | null>(null);
  const uploadTargetRef = useRef<UploadTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<{ userId: string; nickname?: string; username?: string; avatarUrl?: string } | null>(null);
  type ConfigVersion = { id: string; created_at: string; note?: string | null };
  const [versions, setVersions] = useState<ConfigVersion[]>([]);
  const [versionNote, setVersionNote] = useState<string>("");
  const [collapsed, setCollapsed] = useState({
    hero: false,
    brands: false,
    students: false,
    photoWall: false,
    curators: false,
    mod5: false,
  });
  const [studentCaseQuery, setStudentCaseQuery] = useState("");
  const [studentCaseResults, setStudentCaseResults] = useState<CaseSearchItem[]>([]);
  const [studentCaseSearching, setStudentCaseSearching] = useState(false);
  const [studentCaseSearchError, setStudentCaseSearchError] = useState<string | null>(null);
  const [onshowCourseOptions, setOnshowCourseOptions] = useState<OnshowCourseOption[]>([]);
  const [onshowCourseLoading, setOnshowCourseLoading] = useState(false);
  const [onshowCourseError, setOnshowCourseError] = useState<string | null>(null);
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const brandRef = useRef<HTMLDivElement | null>(null);
  const breakRef = useRef<HTMLDivElement | null>(null);
  const designedRef = useRef<HTMLDivElement | null>(null);
  const [scrollY, setScrollY] = useState(0);
  const [containerH, setContainerH] = useState(0);
  const [brandTop, setBrandTop] = useState(0);
  const [breakTop, setBreakTop] = useState(0);
  const [designedTop, setDesignedTop] = useState(0);
  
  // 固定定位相关状态
  // 恢复三种预览窗口显示模式
  type PreviewMode = 'normal' | 'fixed-top' | 'fixed-bottom';
  
  const [previewMode, setPreviewMode] = useState<PreviewMode>('normal');
  const [elementRect, setElementRect] = useState<DOMRect | null>(null);
  const [lastScrollY, setLastScrollY] = useState(0); // 用于跟踪滚动方向
  const [isTransitioning, setIsTransitioning] = useState(false); // 防止频繁切换，避免闪烁
  const [prevPreviewMode, setPrevPreviewMode] = useState<PreviewMode>('normal'); // 记录上一个模式，用于平滑过渡
  
  // 元素引用
  const previewRef = useRef<HTMLDivElement>(null);
  const placeholderRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const prestoredConfigRef = useRef<HTMLDivElement>(null);
  
  const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => setScrollY(e.currentTarget.scrollTop);

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      try {
        const [meRes, cfgRes, verRes] = await Promise.all([
          fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch("/api/home/config").then((r) => r.json()).catch(() => ({ data: null })),
          fetch("/api/home/versions").then((r) => (r.ok ? r.json() : { data: [] })).catch(() => ({ data: [] })),
        ]);
        if (!meRes || !meRes.userId) {
          location.href = "/login";
          return;
        }
        setSessionUser(meRes);
        const normalized = ensureDefaults({
          ...defaultHomeConfig,
          ...(cfgRes?.data || {}),
        } as HomeConfig);
        normalized.curators.buttons = normalizeCurators(normalized.curators?.buttons || []);
        setConfig(normalized);
        setVersions(Array.isArray(verRes?.data) ? verRes.data : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "加载失败");
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  useEffect(() => {
    if (!sessionUser?.userId) return;

    let cancelled = false;
    const loadOnshowCourses = async () => {
      setOnshowCourseError(null);
      setOnshowCourseLoading(true);
      try {
        const res = await fetch(`/api/courses?onshow=true&_=${Date.now()}`);
        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          const message = typeof payload?.error === "string" ? payload.error : "加载课程失败";
          throw new Error(message);
        }
        const list = Array.isArray(payload) ? payload : [];
        const normalized: OnshowCourseOption[] = list
          .map((c: any) => ({
            course_id: typeof c?.course_id === "string" ? c.course_id : "",
            title: typeof c?.title === "string" ? c.title : "",
            description: typeof c?.description === "string" ? c.description : "",
            cover_image: typeof c?.cover_image === "string" ? c.cover_image : null,
          }))
          .filter((c) => !!c.course_id);

        if (cancelled) return;
        setOnshowCourseOptions(normalized);
        setSelectedCourseId((prev) => (prev && normalized.some((c) => c.course_id === prev) ? prev : ""));
      } catch (err) {
        if (cancelled) return;
        setOnshowCourseOptions([]);
        setOnshowCourseError(err instanceof Error ? err.message : "加载课程失败");
      } finally {
        if (!cancelled) setOnshowCourseLoading(false);
      }
    };

    loadOnshowCourses();
    return () => {
      cancelled = true;
    };
  }, [sessionUser?.userId]);

  useEffect(() => {
    const maxIndex = Math.max(0, config.photoWall.slides.length - 1);
    setSelectedSlideIndex((prev) => Math.min(prev, maxIndex));
  }, [config.photoWall.slides.length]);

  useEffect(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    setContainerH(sc.clientHeight || 0);
    const sct = sc.getBoundingClientRect().top;
    const getTop = (el: HTMLElement | null) => (el ? el.getBoundingClientRect().top - sct + sc.scrollTop : 0);
    setBrandTop(getTop(brandRef.current));
    setBreakTop(getTop(breakRef.current));
    setDesignedTop(getTop(designedRef.current));
  }, [config]);



  // 实现滚动事件监听，监测元素位置
  useEffect(() => {
    const handleScroll = debounce(() => {
      if (previewRef.current && containerRef.current && prestoredConfigRef.current && !isTransitioning) {
        const style = getComputedStyle(document.documentElement);
        const topbarHeight = parseInt(style.getPropertyValue('--topbar-height')) || 64;
        const contentGap = parseInt(style.getPropertyValue('--content-gap')) || 16;
        const scrollY = window.scrollY;
        const isScrollingDown = scrollY > lastScrollY;
        setLastScrollY(scrollY);
        
        // 获取所有元素的实时位置信息
        const prestoredConfigRect = prestoredConfigRef.current.getBoundingClientRect();
        const previewRect = previewRef.current.getBoundingClientRect();
        const containerRect = containerRef.current.getBoundingClientRect();
        
        // 计算关键位置和距离
        const prestoredConfigTop = prestoredConfigRect.top;
        const prestoredConfigHeight = prestoredConfigRect.height;
        const prestoredConfigMiddle = prestoredConfigTop + prestoredConfigHeight / 2;
        const containerBottom = containerRect.bottom;
        const viewportHeight = window.innerHeight;
        
        // 重置过渡标志
        setIsTransitioning(true);
        
        // 核心逻辑：实现智能吸顶和联动效果
        // 当页面滚回到顶部时，预览窗口回归初始位置
        if (scrollY === 0) {
          if (previewMode !== 'normal') {
            setPrevPreviewMode(previewMode);
            setPreviewMode('normal');
            setElementRect(previewRect);
          } else {
            setIsTransitioning(false);
          }
        } else if (isScrollingDown) {
          // 向下滚动
          if (prestoredConfigMiddle <= viewportHeight) {
            // 预存配置管理窗体中部可见，移除吸顶效果
            if (previewMode !== 'normal') {
              setPrevPreviewMode(previewMode);
              setPreviewMode('normal');
              setElementRect(previewRect);
            } else {
              setIsTransitioning(false);
            }
          } else if (containerBottom <= topbarHeight && previewMode !== 'fixed-top') {
            // 官网参数配置窗体底部不可见，设置固定顶部（无顶部间距）
            setPrevPreviewMode(previewMode);
            setPreviewMode('fixed-top');
            setElementRect(previewRect);
          } else {
            // 其他情况，重置过渡标志
            setIsTransitioning(false);
          }
        } else {
          // 向上滚动
          if (containerBottom <= topbarHeight && previewMode !== 'fixed-top') {
            // 官网参数配置窗体底部不可见，恢复吸顶效果
            setPrevPreviewMode(previewMode);
            setPreviewMode('fixed-top');
            setElementRect(previewRect);
          } else if (prestoredConfigMiddle > viewportHeight && previewMode !== 'fixed-top') {
            // 预存配置管理窗体中部不可见，恢复吸顶效果
            setPrevPreviewMode(previewMode);
            setPreviewMode('fixed-top');
            setElementRect(previewRect);
          } else {
            // 其他情况，重置过渡标志
            setIsTransitioning(false);
          }
        }
        
        // 短暂延迟后重置过渡标志，避免频繁切换
        setTimeout(() => setIsTransitioning(false), 150); // 增加延迟，避免频繁切换导致闪烁
      }
    }, 80); // 增加防抖时间，优化性能和平滑度

    // 添加滚动事件监听
    window.addEventListener('scroll', handleScroll, { passive: true });
    
    // 初始检查
    handleScroll();
    
    // 清理事件监听
    return () => window.removeEventListener('scroll', handleScroll);
  }, [previewMode, lastScrollY, isTransitioning]);

  // 应用固定定位样式
  useEffect(() => {
    if (previewRef.current && elementRect) {
      const style = getComputedStyle(document.documentElement);
      const topbarHeight = parseInt(style.getPropertyValue('--topbar-height')) || 64;
      const contentGap = parseInt(style.getPropertyValue('--content-gap')) || 16;
      
      // 重置所有样式
      previewRef.current.style.position = '';
      previewRef.current.style.top = '';
      previewRef.current.style.left = '';
      previewRef.current.style.bottom = '';
      previewRef.current.style.width = '';
      previewRef.current.style.height = '';
      previewRef.current.style.maxHeight = '';
      previewRef.current.style.zIndex = '';
      previewRef.current.style.margin = '';
      previewRef.current.style.transform = '';
      previewRef.current.style.boxSizing = '';
      previewRef.current.style.overflow = '';
      
      // 添加平滑过渡效果，避免闪烁
      previewRef.current.style.transition = 'all 0.3s ease-in-out';
      
      // 实现智能吸顶样式
      switch (previewMode) {
        case 'fixed-top':
          // 固定在视口顶部，无任何顶部间距
          previewRef.current.style.position = 'fixed';
          previewRef.current.style.top = '0px'; // 无顶部间距
          previewRef.current.style.left = `${elementRect.left}px`;
          previewRef.current.style.width = `${elementRect.width}px`;
          previewRef.current.style.height = `${elementRect.height}px`;
          previewRef.current.style.maxHeight = 'calc(100vh)'; // 可占据整个视口高度
          previewRef.current.style.zIndex = '998'; // 确保在页面元素上方
          previewRef.current.style.margin = '0';
          break;
          
        case 'fixed-bottom':
          // 固定在视口底部，与配置项窗体底部保持平齐
          previewRef.current.style.position = 'fixed';
          previewRef.current.style.bottom = `${contentGap}px`; // 与底部保持间距
          previewRef.current.style.left = `${elementRect.left}px`;
          previewRef.current.style.width = `${elementRect.width}px`;
          previewRef.current.style.height = `${elementRect.height}px`;
          previewRef.current.style.maxHeight = 'calc(100vh - var(--topbar-height) - var(--content-gap) * 2)';
          previewRef.current.style.zIndex = '998'; // 确保在页面元素上方
          previewRef.current.style.margin = '0';
          break;
          
        case 'normal':
        default:
          // 正常的文档流位置
          previewRef.current.style.position = 'sticky';
          previewRef.current.style.top = 'calc(var(--topbar-height) + var(--content-gap))';
          previewRef.current.style.maxHeight = 'calc(100vh - var(--topbar-height) - var(--content-gap) * 2)';
          previewRef.current.style.zIndex = 'auto'; // 恢复默认层级
          break;
      }
    }
  }, [previewMode, elementRect]);

  // 实现占位符逻辑，避免布局偏移
  useEffect(() => {
    if (placeholderRef.current && elementRect) {
      // 当预览窗口为固定定位时（fixed-top 或 fixed-bottom），显示占位符
      const isFixedMode = previewMode === 'fixed-top' || previewMode === 'fixed-bottom';
      
      if (isFixedMode) {
        // 显示占位符，使用精确的尺寸
        placeholderRef.current.style.display = 'block';
        placeholderRef.current.style.height = `${elementRect.height}px`;
        placeholderRef.current.style.width = `${elementRect.width}px`;
        placeholderRef.current.style.margin = '0'; // 固定margin，避免计算差异
        placeholderRef.current.style.boxSizing = 'border-box';
      } else {
        // 隐藏占位符
        placeholderRef.current.style.display = 'none';
        placeholderRef.current.style.height = '0';
        placeholderRef.current.style.width = '0';
        placeholderRef.current.style.margin = '0';
        placeholderRef.current.style.boxSizing = 'border-box';
      }
    }
  }, [previewMode, elementRect]);

  // 实现响应式处理
  useEffect(() => {
    const handleResize = () => {
      if (previewRef.current && containerRef.current) {
        // 窗口大小变化时，重新计算位置
        const style = getComputedStyle(document.documentElement);
        const topbarHeight = parseInt(style.getPropertyValue('--topbar-height')) || 64;
        
        // 更新元素尺寸记录，确保响应式调整后尺寸正确
        if (previewMode === 'fixed-top') {
          setElementRect(previewRef.current.getBoundingClientRect());
        }
        
        // 检查是否需要更新位置或模式
        if (containerRef.current && prestoredConfigRef.current) {
          const prestoredConfigRect = prestoredConfigRef.current.getBoundingClientRect();
          const containerRect = containerRef.current.getBoundingClientRect();
          const viewportHeight = window.innerHeight;
          
          // 计算关键位置
          const prestoredConfigTop = prestoredConfigRect.top;
          const prestoredConfigHeight = prestoredConfigRect.height;
          const prestoredConfigMiddle = prestoredConfigTop + prestoredConfigHeight / 2;
          const containerBottom = containerRect.bottom;
          
          // 重新评估模式，避免在resize时频繁切换
          if (!isTransitioning) {
            if (prestoredConfigMiddle <= viewportHeight) {
              // 预存配置管理窗体中部可见，切换到正常模式
              setPreviewMode('normal');
            } else if (containerBottom <= topbarHeight) {
              // 官网参数配置窗体底部不可见，切换到固定顶部模式
              setPreviewMode('fixed-top');
            }
          }
        }
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [previewMode, isTransitioning]);

  const updateHeroField = <K extends keyof HomeConfig["hero"]>(key: K, value: HomeConfig["hero"][K]) => {
    setConfig((prev) => ({ ...prev, hero: { ...prev.hero, [key]: value } }));
  };

  const updateBrands = (items: BrandItem[]) => setConfig((prev) => ({ ...prev, brands: { items } }));
  const updateStudents = (items: StudentItem[]) => setConfig((prev) => ({ ...prev, students: { items } }));
  const updateSlides = (slides: PhotoSlide[]) => setConfig((prev) => ({ ...prev, photoWall: { slides } }));
  const updateCurators = (buttons: CuratorButton[]) =>
    setConfig((prev) => ({ ...prev, curators: { buttons: normalizeCurators(buttons) } }));
  const updateBreakCycle = (items: { en: string; zh: string }[]) =>
    setConfig((prev) => ({ ...prev, breakCycle: { items } }));
  const updateDesignedFor = (items: { en: string; zh: string; extraZh?: string }[]) =>
    setConfig((prev) => ({ ...prev, designedFor: { items } }));

  const applyCourseToSlide = () => {
    setOnshowCourseError(null);
    if (config.photoWall.slides.length === 0) {
      setOnshowCourseError("请先新增卡片");
      return;
    }
    const slide = config.photoWall.slides[selectedSlideIndex];
    if (!slide) {
      setOnshowCourseError("请选择要填充的卡片");
      return;
    }
    const course = onshowCourseOptions.find((c) => c.course_id === selectedCourseId);
    if (!course) {
      setOnshowCourseError("请选择课程");
      return;
    }
    updateSlides(
      config.photoWall.slides.map((s, idx) =>
        idx === selectedSlideIndex
          ? {
              ...s,
              image: course.cover_image || "",
              title: course.title || "",
              description: course.description || "",
              buttonLink: `/pages/courses/player?courseId=${course.course_id}`,
            }
          : s,
      ),
    );
  };

  const searchStudentCases = async () => {
    setStudentCaseSearchError(null);
    setStudentCaseSearching(true);
    try {
      const params = new URLSearchParams();
      const q = studentCaseQuery.trim();
      if (q) params.set("q", q);
      params.set("limit", "10");
      const res = await fetch(`/api/cases/search?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = typeof payload?.error === "string" ? payload.error : "搜索失败";
        throw new Error(message);
      }
      setStudentCaseResults(normalizeCaseSearchItems(payload?.data));
    } catch (err) {
      setStudentCaseResults([]);
      setStudentCaseSearchError(err instanceof Error ? err.message : "搜索失败");
    } finally {
      setStudentCaseSearching(false);
    }
  };

  const addStudentFromCase = (item: CaseSearchItem) => {
    setStudentCaseSearchError(null);
    if (config.students.items.length >= 9) {
      setStudentCaseSearchError("最多添加 9 个学员");
      return;
    }
    if (config.students.items.some((s) => s.caseId && s.caseId === item.id)) {
      setStudentCaseSearchError("该案例已添加到优秀学员");
      return;
    }
    updateStudents([
      ...config.students.items,
      {
        id: genId("stu"),
        avatar: item.user_avatar,
        name: item.user_name,
        title: item.title,
        remark: item.content,
        images: item.images,
        caseId: item.id,
      },
    ]);
    setStudentCaseResults((prev) => prev.filter((x) => x.id !== item.id));
  };

  const uploadToCos = async (file: File, folder: string) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);
    const res = await fetch("/api/uploads/cos", {
      method: "POST",
      body: formData,
    });
    if (!res.ok) throw new Error("上传失败");
    const data = await res.json();
    return data.url as string;
  };

  const openFilePicker = (target: UploadTarget) => {
    setUploading(target);
    uploadTargetRef.current = target;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const target = uploadTargetRef.current;
    const file = event.target.files?.[0];
    if (!file || !target) return;
    setError(null);
    try {
      setUploading(target);
      let folder = "home";
      if (target.type === "student") folder = "home/students";
      if (target.type === "slide") folder = "home/slides";
      const url = await uploadToCos(file, folder);
      if (target.type === "hero") {
        updateHeroField("backgroundImage", url);
      } else if (target.type === "student") {
        updateStudents(
          config.students.items.map((s, idx) => (idx === target.index ? { ...s, avatar: url } : s)),
        );
      } else if (target.type === "slide") {
        updateSlides(
          config.photoWall.slides.map((s, idx) => (idx === target.index ? { ...s, image: url } : s)),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(null);
      uploadTargetRef.current = null;
      event.target.value = "";
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/home/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      });
      if (!response.ok) {
        throw new Error("保存失败");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (confirm("确定恢复默认配置？")) {
      setConfig(ensureDefaults(defaultHomeConfig));
    }
  };

  const toggleSection = (key: keyof typeof collapsed) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const previewConfig = useMemo(() => config, [config]);
  const heroTitles = previewConfig.hero.titles.filter(Boolean);
  const brandItems = previewConfig.brands.items.slice(0, 6);
  const students = previewConfig.students.items.slice(0, 9);
  const slides = previewConfig.photoWall.slides;
  const curators = normalizeCurators(previewConfig.curators.buttons || []).filter((c) => c.enabled);
  const bgStyle = previewConfig.hero.backgroundImage
    ? {
        backgroundImage: `url(${previewConfig.hero.backgroundImage})`,
      }
    : {};
  const heroContentStyle = {
    opacity: "1",
  } as React.CSSProperties;
  const brandCardStyle = (_?: number) => ({}) as React.CSSProperties;
  const breakItemStyle = (_?: number) => ({}) as React.CSSProperties;
  const designedItemStyle = (_?: number) => ({}) as React.CSSProperties;

  const breakItems = (previewConfig.breakCycle?.items && previewConfig.breakCycle.items.length > 0)
    ? previewConfig.breakCycle.items
    : [
        { en: "WARDROBE PANIC", zh: "衣橱爆满 却无衣可穿" },
        { en: "IDENTITY LOST", zh: "盲目跟风 渐渐迷失自我" },
        { en: "INVISIBLE", zh: "形象平庸 在人群中隐形" },
      ];

  const designedFor = (previewConfig.designedFor?.items && previewConfig.designedFor.items.length > 0)
    ? previewConfig.designedFor.items
    : [
        { en: "FOUNDER", zh: "创业女性", extraZh: "打造有辨识度的个人 IP，让形象成为商业名片" },
        { en: "ELITE", zh: "职场精英", extraZh: "沉淀风格资产，提升职场信任感与曝光度" },
        { en: "VISIONARY", zh: "审美觉醒者", extraZh: "建立专属审美体系，形成稳定的表达风格" },
      ];

  if (loading) {
    return <div className="glass-panel shadow-border p-5 text-sm text-muted">加载中...</div>;
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">
          {error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[420px_1fr]" ref={containerRef}>
        <section className="glass-panel shadow-border space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">配置项</h2>
              <p className="text-xs text-muted hidden">功能与 home-config.vue 对齐</p>
            </div>
            <div className="flex items-center gap-2">
              <button
              className="rounded-xl border border-border px-3 py-2 text-xs text-muted"
              onClick={handleReset}
            >
              恢复默认
            </button>
              <button
                className="btn-primary px-4 py-2 text-sm font-semibold disabled:opacity-60"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? "保存中..." : "保存配置"}
              </button>
            </div>
          </div>

          {/* 头图模块 */}
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  className="rounded-lg border px-2 py-1 text-[11px] text-muted"
                  style={{ borderColor: "var(--border)" }}
                  onClick={() => toggleSection("hero")}
                >
                  {collapsed.hero ? "展开" : "收起"}
                </button>
                <h3 className="text-base font-semibold text-white">头图模块</h3>
              </div>
              <button
                className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                onClick={() => openFilePicker({ type: "hero" })}
              >
                更换背景图
              </button>
            </div>
            {!collapsed.hero && (
              <div className="mt-3 space-y-3">
                <div className="rounded-xl bg-white/5 p-3 text-xs text-muted">
                  当前背景：{config.hero.backgroundImage ? "已上传" : "未上传"}（支持粘贴 URL）
                </div>
                <input
                  className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                  placeholder="背景图 URL"
                  value={config.hero.backgroundImage}
                  onChange={(e) => updateHeroField("backgroundImage", e.target.value)}
                />
                <div className="space-y-2">
                  <p className="text-xs text-muted">标题（可多行）</p>
                  {config.hero.titles.map((title, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        value={title}
                        onChange={(e) =>
                          updateHeroField(
                            "titles",
                            config.hero.titles.map((t, i) => (i === idx ? e.target.value : t)),
                          )
                        }
                        placeholder="请输入标题"
                      />
                      <button
                        className="rounded-lg border border-border px-3 py-2 text-xs text-muted"
                        onClick={() =>
                          updateHeroField(
                            "titles",
                            config.hero.titles.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        删除
                      </button>
                    </div>
                  ))}
                  <button
                className="rounded-lg border border-border px-3 py-2 text-xs text-muted"
                onClick={() => updateHeroField("titles", [...config.hero.titles, ""])}
              >
                新增标题
              </button>
                </div>

                <textarea
                  className="w-full rounded-xl border px-3 py-2 text-sm text-muted"
                  style={{ borderColor: "var(--border)" }}
                  placeholder="描述"
                  value={config.hero.description}
                  onChange={(e) => updateHeroField("description", e.target.value)}
                />

                <div className="space-y-2">
                  <p className="text-xs text-muted">顶部角标（每行三个）</p>
                  {config.hero.chips.map((chip, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        value={chip}
                        onChange={(e) =>
                          updateHeroField(
                            "chips",
                            config.hero.chips.map((c, i) => (i === idx ? e.target.value : c)),
                          )
                        }
                        placeholder="角标文案"
                      />
                      <button
                        className="rounded-lg border border-border px-3 py-2 text-xs text-muted"
                        onClick={() =>
                          updateHeroField(
                            "chips",
                            config.hero.chips.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        删除
                      </button>
                    </div>
                  ))}
                  <button
                className="rounded-lg border border-border px-3 py-2 text-xs text-muted"
                onClick={() => updateHeroField("chips", [...config.hero.chips, ""])}
              >
                新增角标
              </button>
                </div>
                  {/* 隐藏元素，恢复时去除hidden即可 */}
                <input
                  className="hidden w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                  placeholder="按钮链接 /pages/..."
                  value={config.hero.buttonLink || ""}
                  onChange={(e) => updateHeroField("buttonLink", e.target.value)}
                />
              </div>
            )}
          </div>

          {/* 品牌模块 */}
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                className="rounded-lg border border-border px-2 py-1 text-[11px] text-muted"
                onClick={() => toggleSection("brands")}
              >
                {collapsed.brands ? "展开" : "收起"}
              </button>
                <h3 className="text-base font-semibold text-white">品牌模块</h3>
              </div>
              <button
                className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                onClick={() => updateBrands([...config.brands.items, { id: genId("brand"), titleEn: "", titleZh: "" }])}
                disabled={config.brands.items.length >= 6}
              >
                新增品牌位
              </button>
            </div>
            {!collapsed.brands && (
              <div className="mt-3 space-y-3">
                {config.brands.items.map((brand, idx) => (
                  <div key={brand.id || idx} className="rounded-xl border border-border bg-surface p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-white">品牌位 {idx + 1}</p>
                      <button
                        className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                        onClick={() => updateBrands(config.brands.items.filter((_, i) => i !== idx))}
                      >
                        删除
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2">
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="英文标题"
                        value={brand.titleEn}
                        onChange={(e) =>
                          updateBrands(
                            config.brands.items.map((b, i) => (i === idx ? { ...b, titleEn: e.target.value } : b)),
                          )
                        }
                      />
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="中文标题"
                        value={brand.titleZh}
                        onChange={(e) =>
                          updateBrands(
                            config.brands.items.map((b, i) => (i === idx ? { ...b, titleZh: e.target.value } : b)),
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 优秀学员 */}
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                className="rounded-lg border border-border px-2 py-1 text-[11px] text-muted"
                onClick={() => toggleSection("students")}
              >
                {collapsed.students ? "展开" : "收起"}
              </button>
                <h3 className="text-base font-semibold text-white">优秀学员</h3>
              </div>
              <button
                className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                onClick={() =>
                  updateStudents([...config.students.items, { id: genId("stu"), avatar: "", name: "", title: "", remark: "", images: [] }])
                }
                disabled={config.students.items.length >= 9}
              >
                新增学员
              </button>
            </div>
            {!collapsed.students && (
              <div className="mt-3 space-y-3">
                <div className="rounded-xl border border-border bg-white/5 p-3">
                  <p className="text-xs text-muted">检索已发布案例（仅当前账号）</p>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                      placeholder="搜索学员名 / 标题"
                      value={studentCaseQuery}
                      onChange={(e) => setStudentCaseQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          searchStudentCases();
                        }
                      }}
                    />
                    <button
                      className="shrink-0 rounded-xl border border-border px-3 py-2 text-xs text-muted disabled:opacity-60"
                      onClick={searchStudentCases}
                      disabled={studentCaseSearching}
                    >
                      {studentCaseSearching ? "搜索中..." : "搜索"}
                    </button>
                  </div>
                  {studentCaseSearchError && (
                    <div className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-100">
                      {studentCaseSearchError}
                    </div>
                  )}
                  {studentCaseResults.length > 0 && (
                    <div className="mt-2 max-h-64 overflow-auto rounded-xl border border-border bg-surface">
                      {studentCaseResults.map((item) => {
                        const alreadyAdded = config.students.items.some((s) => s.caseId && s.caseId === item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className="flex w-full items-center gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-white/5 disabled:opacity-60"
                            onClick={() => addStudentFromCase(item)}
                            disabled={alreadyAdded}
                          >
                            <div className="h-9 w-9 rounded-full border border-white/10 bg-white/5 p-[2px] shrink-0">
                              {item.user_avatar ? (
                                <div className="relative h-full w-full overflow-hidden rounded-full">
                                  <Image src={item.user_avatar} alt={item.user_name || "avatar"} fill className="object-cover" unoptimized />
                                </div>
                              ) : (
                                <div className="h-full w-full rounded-full bg-white/10 flex items-center justify-center text-[10px] text-white/40">
                                  头像
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-white">
                                {item.user_name || "未命名学员"}
                                {alreadyAdded ? <span className="ml-2 text-xs text-white/40">已添加</span> : null}
                              </p>
                              <p className="truncate text-xs text-white/60">{item.title || "（无标题）"}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                {config.students.items.map((stu, idx) => (
                  <div key={stu.id || idx} className="rounded-xl border border-border bg-surface p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-white">学员 {idx + 1}</p>
                      <div className="flex items-center gap-2">
                        <button
                        className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                        onClick={() => openFilePicker({ type: "student", index: idx })}
                      >
                        上传头像
                      </button>
                      <button
                        className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                        onClick={() => updateStudents(config.students.items.filter((_, i) => i !== idx))}
                      >
                        删除
                      </button>
                      </div>
                    </div>
                    {stu.caseId && <p className="mt-2 text-xs text-muted">关联案例: {stu.caseId}</p>}
                    <div className="mt-2 flex flex-col gap-3">
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-white/5 p-3 text-center text-xs text-muted shrink-0">
                          {stu.avatar ? (
                            <div className="relative h-16 w-16 overflow-hidden rounded-full">
                              <Image src={stu.avatar} alt="avatar" fill className="object-cover" unoptimized />
                            </div>
                          ) : (
                            <div className="h-16 w-16 flex items-center justify-center">未上传</div>
                          )}
                        </div>
                        <div className="flex-1 space-y-2">
                          <input
                              className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                              placeholder="姓名"
                              value={stu.name}
                              onChange={(e) =>
                                updateStudents(
                                  config.students.items.map((s, i) => (i === idx ? { ...s, name: e.target.value } : s)),
                                )
                              }
                            />
                            <input
                              className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                              placeholder="标题"
                              value={stu.title || ""}
                              onChange={(e) =>
                                updateStudents(
                                  config.students.items.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)),
                                )
                              }
                            />
                            <textarea
                              className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted resize-none"
                              placeholder="内容（支持多行）"
                              rows={2}
                              value={stu.remark}
                              onChange={(e) =>
                                updateStudents(
                                  config.students.items.map((s, i) => (i === idx ? { ...s, remark: e.target.value } : s)),
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.stopPropagation();
                                }
                              }}
                            />
                            {!!(stu.images && stu.images.length) && (
                              <div className="flex flex-wrap gap-2">
                                {(stu.images || []).filter(Boolean).slice(0, 6).map((img, imgIdx) => (
                                  <div key={imgIdx} className="relative h-12 w-12 overflow-hidden rounded-lg border border-white/10 bg-white/5">
                                    <Image src={img} alt="case image" fill className="object-cover" unoptimized />
                                  </div>
                                ))}
                              </div>
                            )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 王牌产品模块 */}
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                className="rounded-lg border border-border px-2 py-1 text-[11px] text-muted"
                onClick={() => toggleSection("photoWall")}
              >
                {collapsed.photoWall ? "展开" : "收起"}
              </button>
                <h3 className="text-base font-semibold text-white">王牌产品</h3>
              </div>
              <button
                className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                onClick={() =>
                  updateSlides([
                    ...config.photoWall.slides,
                    { id: genId("slide"), image: "", caption: "", title: "", description: "", buttonLink: "", buttonText: "" },
                  ])
                }
              >
                新增卡片
              </button>
            </div>
            {!collapsed.photoWall && (
              <div className="mt-3 space-y-3">
                <div className="rounded-xl border border-border bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">从课程填充卡片</p>
                    <p className="text-xs text-muted">{onshowCourseLoading ? "加载中..." : `可选课程：${onshowCourseOptions.length} 个`}</p>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      className="w-full rounded-xl border border-border bg-transparent px-3 py-2 text-sm text-muted"
                      value={selectedSlideIndex}
                      onChange={(e) => setSelectedSlideIndex(parseInt(e.target.value, 10) || 0)}
                      disabled={config.photoWall.slides.length === 0}
                    >
                      {config.photoWall.slides.length === 0 ? (
                        <option value={0}>请先新增卡片</option>
                      ) : (
                        config.photoWall.slides.map((s, idx) => (
                          <option key={s.id || idx} value={idx}>
                            {`卡片 ${idx + 1}${s.title ? `：${s.title}` : ""}`}
                          </option>
                        ))
                      )}
                    </select>
                    <select
                      className="w-full rounded-xl border border-border bg-transparent px-3 py-2 text-sm text-muted"
                      value={selectedCourseId}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                      disabled={onshowCourseLoading || onshowCourseOptions.length === 0}
                    >
                      {onshowCourseOptions.length === 0 ? (
                        <option value="">{onshowCourseLoading ? "加载课程中..." : "暂无可选课程（仅显示已上架课程）"}</option>
                      ) : (
                        <>
                          <option value="" disabled>
                            请选择课程
                          </option>
                          {onshowCourseOptions.map((c) => (
                            <option key={c.course_id} value={c.course_id}>
                              {c.title || c.course_id}
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                    <button
                      className="rounded-xl border border-border px-3 py-2 text-xs text-muted disabled:opacity-50"
                      onClick={applyCourseToSlide}
                      disabled={onshowCourseLoading || config.photoWall.slides.length === 0 || !selectedCourseId}
                      type="button"
                    >
                      应用到卡片
                    </button>
                  </div>
                  {onshowCourseError && <p className="mt-2 text-xs text-red-200">{onshowCourseError}</p>}
                  {!onshowCourseError && onshowCourseOptions.length === 0 && !onshowCourseLoading && (
                    <p className="mt-2 text-xs text-muted">提示：请先在“课程管理”里将课程设置为上架（onshow=true）。</p>
                  )}
                </div>
                {config.photoWall.slides.map((slide, idx) => (
                  <div key={slide.id || idx} className="rounded-xl border border-border bg-surface p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-white">卡片 {idx + 1}</p>
                      <div className="flex items-center gap-2">
                        <button
                            className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                            onClick={() => openFilePicker({ type: "slide", index: idx })}
                          >
                            上传封面
                          </button>
                          {config.photoWall.slides.length > 1 && (
                            <button
                              className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                              onClick={() => updateSlides(config.photoWall.slides.filter((_, i) => i !== idx))}
                            >
                              删除
                            </button>
                          )}
                      </div>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2">
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="标题"
                        value={slide.title}
                        onChange={(e) =>
                          updateSlides(config.photoWall.slides.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)))
                        }
                      />
                      <textarea
                        className="w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="简介"
                        value={slide.description}
                        onChange={(e) =>
                          updateSlides(config.photoWall.slides.map((s, i) => (i === idx ? { ...s, description: e.target.value } : s)))
                        }
                      />
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="按钮文案（可选）"
                        value={slide.buttonText || ""}
                        onChange={(e) =>
                          updateSlides(config.photoWall.slides.map((s, i) => (i === idx ? { ...s, buttonText: e.target.value } : s)))
                        }
                      />
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="按钮链接（可选）"
                        value={slide.buttonLink || ""}
                        onChange={(e) =>
                          updateSlides(config.photoWall.slides.map((s, i) => (i === idx ? { ...s, buttonLink: e.target.value } : s)))
                        }
                      />
                      <div className="rounded-lg bg-white/5 p-3 text-xs text-muted">
                        {slide.image ? (
                          <div className="relative h-32 w-full overflow-hidden rounded-lg">
                            <Image src={slide.image} alt="slide" fill className="object-cover" unoptimized />
                          </div>
                        ) : (
                          "未上传封面"
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 模块五文案 */}
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                className="rounded-lg border border-border px-2 py-1 text-[11px] text-muted"
                onClick={() => toggleSection("mod5")}
              >
                {collapsed.mod5 ? "展开" : "收起"}
              </button>
                <h3 className="text-base font-semibold text-white">模块五文案</h3>
              </div>
            </div>
            {!collapsed.mod5 && (
              <div className="mt-3 space-y-5">
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-white">BREAK THE CYCLE（中英文对）</p>
                  {(config.breakCycle?.items || []).map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-border bg-surface p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-white">文案 {idx + 1}</p>
                        <button
                          className="rounded-lg border px-3 py-1 text-xs text-muted"
                          style={{ borderColor: "var(--border)" }}
                          onClick={() => updateBreakCycle((config.breakCycle?.items || []).filter((_, i) => i !== idx))}
                        >
                          删除
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                        <input
                          className="rounded-xl border px-3 py-2 text-sm text-muted"
                          style={{ borderColor: "var(--border)" }}
                          placeholder="英文"
                          value={item.en}
                          onChange={(e) =>
                            updateBreakCycle((config.breakCycle?.items || []).map((it, i) => (i === idx ? { ...it, en: e.target.value } : it)))
                          }
                        />
                        <input
                          className="rounded-xl border px-3 py-2 text-sm text-muted"
                          style={{ borderColor: "var(--border)" }}
                          placeholder="中文"
                          value={item.zh}
                          onChange={(e) =>
                            updateBreakCycle((config.breakCycle?.items || []).map((it, i) => (i === idx ? { ...it, zh: e.target.value } : it)))
                          }
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                    onClick={() => updateBreakCycle([...(config.breakCycle?.items || []), { en: "", zh: "" }])}
                  >
                    新增文案
                  </button>
                </div>

                <div className="space-y-3">
                  <p className="text-sm font-semibold text-white">DESIGNED FOR（中英文对，可选补充）</p>
                  {(config.designedFor?.items || []).map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-border bg-surface p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-white">人群 {idx + 1}</p>
                        <button
                          className="rounded-lg border px-3 py-1 text-xs text-muted"
                          style={{ borderColor: "var(--border)" }}
                          onClick={() => updateDesignedFor((config.designedFor?.items || []).filter((_, i) => i !== idx))}
                        >
                          删除
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-3">
                        <input
                          className="rounded-xl border px-3 py-2 text-sm text-muted"
                          style={{ borderColor: "var(--border)" }}
                          placeholder="英文"
                          value={item.en}
                          onChange={(e) =>
                            updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, en: e.target.value } : it)))
                          }
                        />
                        <input
                          className="rounded-xl border px-3 py-2 text-sm text-muted"
                          style={{ borderColor: "var(--border)" }}
                          placeholder="中文"
                          value={item.zh}
                          onChange={(e) =>
                            updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, zh: e.target.value } : it)))
                          }
                        />
                        <input
                          className="rounded-xl border px-3 py-2 text-sm text-muted"
                          style={{ borderColor: "var(--border)" }}
                          placeholder="补充中文说明（可选）"
                          value={item.extraZh || ""}
                          onChange={(e) =>
                            updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, extraZh: e.target.value } : it)))
                          }
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                    onClick={() => updateDesignedFor([...(config.designedFor?.items || []), { en: "", zh: "", extraZh: "" }])}
                  >
                    新增人群
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 主理人模块 */}
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items中心 justify-between">
              <div className="flex items-center gap-2">
                <button
                className="rounded-lg border border-border px-2 py-1 text-[11px] text-muted"
                onClick={() => toggleSection("curators")}
              >
                {collapsed.curators ? "展开" : "收起"}
              </button>
                <h3 className="text-base font-semibold text-white">主理人模块</h3>
              </div>
            </div>
            {!collapsed.curators && (
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {normalizeCurators(config.curators.buttons).map((btn, idx) => (
                  <div key={btn.id || idx} className="rounded-xl border border-border bg-surface p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-white">{btn.name}</p>
                      <label className="text-xs text-muted">
                        <input
                          type="checkbox"
                          className="mr-1"
                          checked={btn.enabled}
                          onChange={(e) =>
                            updateCurators(
                              config.curators.buttons.map((b) => (b.platform === btn.platform ? { ...b, enabled: e.target.checked } : b)),
                            )
                          }
                        />
                        显示
                      </label>
                    </div>
                    <input
                      className="mt-2 w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                      placeholder="展示昵称"
                      value={btn.name}
                      onChange={(e) =>
                        updateCurators(
                          config.curators.buttons.map((b) => (b.platform === btn.platform ? { ...b, name: e.target.value } : b)),
                        )
                      }
                    />
                    <input
                      className="mt-2 w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                      placeholder="账号/Handle"
                      value={btn.handle}
                      onChange={(e) =>
                        updateCurators(
                          config.curators.buttons.map((b) => (b.platform === btn.platform ? { ...b, handle: e.target.value } : b)),
                        )
                      }
                    />
                    <input
                      className="mt-2 w-full rounded-xl border border-border px-3 py-2 text-sm text-muted"
                      placeholder="跳转链接"
                      value={btn.url}
                      onChange={(e) =>
                        updateCurators(
                          config.curators.buttons.map((b) => (b.platform === btn.platform ? { ...b, url: e.target.value } : b)),
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 模块五文案 */}
        <section className="glass-panel shadow-border p-4 hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
              className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
              onClick={() => toggleSection("hero")}
            >
              {collapsed.hero ? "展开" : "收起"}
            </button>
              <h3 className="text-base font-semibold text-white">模块五文案</h3>
            </div>
          </div>
          {!collapsed.mod5 && (
            <div className="mt-3 space-y-5">
              <div className="space-y-3">
                <p className="text-sm font-semibold text-white">BREAK THE CYCLE（中英文对）</p>
                {(config.breakCycle?.items || []).map((item, idx) => (
                  <div key={idx} className="rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-white">文案 {idx + 1}</p>
                      <button
                        className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                        onClick={() => updateBreakCycle((config.breakCycle?.items || []).filter((_, i) => i !== idx))}
                      >
                        删除
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="英文"
                        value={item.en}
                        onChange={(e) =>
                          updateBreakCycle((config.breakCycle?.items || []).map((it, i) => (i === idx ? { ...it, en: e.target.value } : it)))
                        }
                      />
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="中文"
                        value={item.zh}
                        onChange={(e) =>
                          updateBreakCycle((config.breakCycle?.items || []).map((it, i) => (i === idx ? { ...it, zh: e.target.value } : it)))
                        }
                      />
                    </div>
                  </div>
                ))}
                <button
                  className="rounded-lg border px-3 py-1 text-xs text-muted"
                  style={{ borderColor: "var(--border)" }}
                  onClick={() => updateBreakCycle([...(config.breakCycle?.items || []), { en: "", zh: "" }])}
                >
                  新增文案
                </button>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold text-white">DESIGNED FOR（中英文对，可选补充）</p>
                {(config.designedFor?.items || []).map((item, idx) => (
                  <div key={idx} className="rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-white">人群 {idx + 1}</p>
                      <button
                        className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                        onClick={() => updateDesignedFor((config.designedFor?.items || []).filter((_, i) => i !== idx))}
                      >
                        删除
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-3">
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="英文"
                        value={item.en}
                        onChange={(e) =>
                          updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, en: e.target.value } : it)))
                        }
                      />
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="中文"
                        value={item.zh}
                        onChange={(e) =>
                          updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, zh: e.target.value } : it)))
                        }
                      />
                      <input
                        className="rounded-xl border border-border px-3 py-2 text-sm text-muted"
                        placeholder="补充中文说明（可选）"
                        value={item.extraZh || ""}
                        onChange={(e) =>
                          updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, extraZh: e.target.value } : it)))
                        }
                      />
                    </div>
                  </div>
                ))}
                <button
                  className="rounded-lg border px-3 py-1 text-xs text-muted"
                  style={{ borderColor: "var(--border)" }}
                  onClick={() => updateDesignedFor([...(config.designedFor?.items || []), { en: "", zh: "", extraZh: "" }])}
                >
                  新增人群
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 预览占位符 - 用于避免布局偏移 */}
        <div 
          ref={placeholderRef}
          style={{
            display: (previewMode === 'fixed-top' || previewMode === 'fixed-bottom') ? 'block' : 'none',
            height: elementRect?.height || 0,
            width: elementRect?.width || 0,
          }}
        />
        
        {/* 预览 */}
        <section 
      ref={previewRef}
      className="glass-panel shadow-border p-4 self-start"
      style={{
        position: 'sticky',
        top: 'calc(var(--topbar-height) + var(--content-gap))',
        maxHeight: 'calc(100vh - var(--topbar-height) - var(--content-gap) * 2)',
      }}
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold text-white">小程序预览</h2>
              <p className="text-sm text-white hidden">复刻 landing.vue 布局与动效</p>
            </div>
            <span className="rounded-lg border border-border px-3 py-1 text-xs text-muted">
        设备：微信小程序
      </span>
          </div>
          <div 
            ref={scrollRef} 
            className="flex items-start justify-center overflow-hidden p-4" 
            style={{ 
              background: "linear-gradient(145deg, rgba(255,255,255,0.03), rgba(0,0,0,0.18))",
              // 固定高度计算，在fixed定位时能正确适应容器高度
              height: '100%',
              maxHeight: 'calc(100vh - var(--topbar-height) - var(--content-gap) * 2 - 73px)'
            }}
          >
            <div className="w-[400px] rounded-[32px] border border-white/10 bg-black shadow-2xl overflow-hidden">
              <div className="h-[700px] overflow-y-auto">
              {/* Hero */}
              <div className="relative h-[520px]">
                <div
                  className={`absolute inset-0 bg-cover bg-center ${!previewConfig.hero.backgroundImage ? "bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900" : ""}`}
                  style={previewConfig.hero.backgroundImage ? bgStyle : {}}
                />
                <div className="absolute inset-0 bg-linear-to-t from-black via-black/50 to-transparent" />
                <div className="absolute left-5 right-5 bottom-16 space-y-4" style={heroContentStyle}>
                  <div className="flex items-center gap-2">
                    <div className="h-[3px] w-12 rounded-full bg-rose-500" />
                    <span className="text-[10px] tracking-[0.25em] text-white/80">FASHION AESTHETICS</span>
                  </div>
                  <div className="space-y-2">
                    {(heroTitles.length ? heroTitles : ["探索无限可能", "重塑艺术体验"]).map((t, i) => (
                      <h2 key={i} className="text-4xl font-semibold leading-tight text-white drop-shadow">
                        {t}
                      </h2>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-1 rounded-full bg-rose-500" />
                    <p className="text-sm text-white/90 line-clamp-2">
                      {previewConfig.hero.description || "这里是副标题描述区域，展示品牌或活动的更多信息，吸引用户继续浏览。"}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 w-4/5">
                    {(previewConfig.hero.chips.length ? previewConfig.hero.chips : ["艺术", "设计", "创新"]).map((chip, idx) => (
                      <span key={idx} className="rounded-full bg-white/15 px-3 py-1 text-[11px] text-white/90">
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-10 bg-black">
                {/* 品牌资质 */}
                <div ref={brandRef} className="px-5 pt-10 space-y-3">
                  <div className="text-center space-y-1">
                    <p className="text-[11px] tracking-[0.3em] text-white/50">CREDENTIALS</p>
                    <p className="text-xl font-semibold text-white">品牌资质</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(brandItems.length ? brandItems : [{ titleEn: "Brand", titleZh: "品牌" }, { titleEn: "Muse", titleZh: "灵感" }]).map((brand, idx) => (
                       <div
                         key={idx}
                         className="rounded-xl border border-white/10 bg-white/5 px-4 py-6"
                         style={brandCardStyle(idx)}
                       >
                        <p className="text-sm font-semibold text-white">{brand.titleEn || "Brand"}</p>
                        <div className="mt-2 h-[2px] w-16 rounded-full bg-rose-500" />
                        <p className="mt-2 text-xs text-white/60">{brand.titleZh || "品牌"}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 优秀学员 */}
                <div className="px-5 space-y-3">
                  <div className="text-center space-y-1">
                    <p className="text-[11px] tracking-[0.3em] text-white/50">EXCELLENT CASES</p>
                    <p className="text-xl font-semibold text-white">优秀学员</p>
                  </div>
                  <div className="flex flex-col gap-3">
                    {(students.length ? students : [{ name: "学员 A", remark: "备注" }, { name: "学员 B", remark: "备注" }, { name: "学员 C", remark: "备注" }]).map((stu, idx) => (
                      <div key={idx} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                        <div className="h-12 w-12 rounded-full border border-white/10 bg-white/5 p-[2px] shrink-0">
                          {('avatar' in stu && (stu as any).avatar) ? (
                            <div className="relative h-full w-full rounded-full overflow-hidden">
                              <Image src={(stu as any).avatar} alt={(stu as any).name || "avatar"} fill className="object-cover" unoptimized />
                            </div>
                          ) : (
                            <div className="h-full w-full rounded-full bg-white/10 flex items-center justify-center text-[10px] text-white/40">头像</div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-white">{(stu as any).name || "学员"}</p>
                          {(stu as any).title ? <p className="text-xs text-white/80 mt-1">{(stu as any).title}</p> : null}
                          <p className="text-xs text-white/60 whitespace-pre-wrap mt-1">{(stu as any).remark || "内容"}</p>
                          {Array.isArray((stu as any).images) && (stu as any).images.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {(stu as any).images
                                .filter((img: unknown): img is string => typeof img === "string" && img.length > 0)
                                .slice(0, 6)
                                .map((img: string, imgIdx: number) => (
                                <div key={imgIdx} className="relative h-12 w-12 overflow-hidden rounded-lg border border-white/10 bg-white/5">
                                  <Image src={img} alt="case image" fill className="object-cover" unoptimized />
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 王牌产品 / 故事卡片 */}
                <div className="px-5 space-y-3">
                  <div className="text-center space-y-1">
                    <p className="text-[11px] tracking-[0.3em] text-white/50">CLASSIC COURSE</p>
                    <p className="text-xl font-semibold text-white">王牌产品</p>
                  </div>
                  <div className="space-y-4">
                    {(slides.length ? slides : [{ title: "卡片标题", description: "简介", image: "" }]).map((slide, idx) => (
                      <div key={idx} className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
                        <div className="relative h-56">
                          {slide.image ? (
                            <Image src={slide.image} alt={slide.title || "cover"} fill className="object-cover" unoptimized />
                          ) : (
                            <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-900" />
                          )}
                          <div className="absolute right-3 top-3 h-10 w-10 rounded-full bg-white/15" />
                        </div>
                        <div className="bg-[#0f1116] p-4 space-y-2">
                          <p className="text-base font-semibold text-white">{slide.title || (('caption' in slide && (slide as any).caption) ? (slide as any).caption : "卡片标题")}</p>
                          <p className="text-sm text-white/60">{slide.description || "简介文案展示区域"}</p>
                          {('buttonText' in slide && (slide as any).buttonText) && (
                            <button className="w-full rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white">
                              {(slide as any).buttonText || "了解更多"}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* BREAK THE CYCLE */}
                <div ref={breakRef} className="px-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="text-rose-500 text-lg font-semibold">×</span>
                    <span className="text-sm tracking-[0.2em] text-white/60">BREAK THE CYCLE</span>
                  </div>
                  <div className="space-y-6">
                     {breakItems.map((item, idx) => (
                      <div key={idx} className="space-y-1" style={breakItemStyle(idx)}>
                        <p className="text-xl font-semibold text-white/80">{item.en}</p>
                        <p className="text-sm text-white/60">/ {item.zh}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Designed For */}
                <div ref={designedRef} className="px-5 space-y-3">
                  <p className="text-xs tracking-[0.2em] text-rose-500">DESIGNED FOR YOU · 适合人群</p>
                  <div className="space-y-3">
                     {designedFor.map((d, idx) => (
                      <div key={idx} className="space-y-1" style={designedItemStyle(idx)}>
                        <div className="flex items-baseline gap-2">
                          <p className="text-lg font-semibold text-white">{d.en}</p>
                          <p className="text-sm text-white/60">/ {d.zh}</p>
                        </div>
                        <p className="text-sm text-white/50" style={designedItemStyle(idx)}>{d.extraZh}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Follow Us */}
                <div className="px-5 pb-10">
                  <div className="rounded-2xl bg-white text-slate-900 p-4 space-y-3">
                    <div>
                      <p className="text-2xl font-bold leading-tight">LET&apos;S CONNECT.</p>
                      <p className="text-sm text-slate-500">Daily inspiration for your aesthetics journey.</p>
                    </div>
                    <div className="space-y-2">
                      {(curators.length ? curators : normalizeCurators([])).map((c, idx) => (
                        <div key={idx} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-white border border-slate-200" />
                            <div className="flex flex-col leading-tight">
                              <span className="text-sm font-semibold text-slate-900">{c.name || "平台"}</span>
                              <span className="text-xs text-slate-500">{c.handle || "@handle"}</span>
                            </div>
                          </div>
                          <button className="text-xs font-semibold text-rose-500">FOLLOW</button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFileChange}
        onClick={(e) => (e.currentTarget.value = "")}
      />
      <section ref={prestoredConfigRef} className="glass-panel shadow-border p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">预存配置管理</h2>
            <p className="text-xs text-muted hidden">来自 home_config_versions，可一键应用或删除</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              className="rounded-xl border border-border px-3 py-2 text-xs text-muted"
              placeholder="备注（可选）"
              value={versionNote}
              onChange={(e) => setVersionNote(e.target.value)}
            />
            <button
              className="btn-primary px-3 py-2 text-xs"
              onClick={async () => {
                try {
                  const note = versionNote || "";
                  const res = await fetch("/api/home/versions", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ note, config }),
                  });
                  if (!res.ok) throw new Error("创建版本失败");
                  const list = await fetch("/api/home/versions").then((r) => r.json());
                  setVersions(Array.isArray(list.data) ? list.data : []);
                } catch (e) {
                  setError("创建版本失败");
                }
              }}
            >
              创建版本
            </button>
            <button
              className="rounded-xl border border-border px-3 py-2 text-xs text-muted"
              onClick={async () => {
                try {
                  const res = await fetch("/api/home/versions");
                  const json = await res.json();
                  setVersions(Array.isArray(json.data) ? json.data : []);
                } catch (e) {
                  setError("拉取版本失败");
                }
              }}
            >
              刷新列表
            </button>
          </div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {versions.map((v) => (
            <div key={v.id} className="rounded-xl border border-border bg-surface p-4">
              <p className="text-sm font-semibold text-white">版本 {String(v.id).slice(0, 8)}</p>
              <p className="text-[11px] text-muted">{new Date(v.created_at).toLocaleString()}</p>
              {v.note ? <p className="mt-1 text-xs text-muted">{v.note}</p> : null}
              <div className="mt-3 flex items-center gap-2">
                <button
                  className="btn-primary px-3 py-1 text-xs"
                  onClick={async () => {
                    try {
                      const me = await fetch("/api/auth/me");
                      if (!me.ok) {
                        location.href = "/login";
                        return;
                      }
                      const res = await fetch(`/api/home/versions/${v.id}/apply`, { method: "POST" });
                      if (!res.ok) throw new Error("应用失败");
                      const r = await fetch("/api/home/config");
                      const j = await r.json();
                      const normalized = ensureDefaults({
                        ...defaultHomeConfig,
                        ...(j?.data || {}),
                      } as HomeConfig);
                      normalized.curators.buttons = normalizeCurators(normalized.curators?.buttons || []);
                      setConfig(normalized);
                    } catch (e) {
                      setError("应用版本失败");
                    }
                  }}
                >
                  应用
                </button>
                <button
                        className="rounded-lg border border-border px-3 py-1 text-xs text-muted"
                        onClick={async () => {
                          try {
                            const res = await fetch(`/api/home/versions/${v.id}/delete`, { method: "POST" });
                            if (!res.ok) throw new Error("删除失败");
                            setVersions((prev) => prev.filter((x) => x.id !== v.id));
                          } catch (e) {
                            setError("删除版本失败");
                          }
                        }}
                      >
                        删除
                      </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    
    {/* 调试信息 - 仅在开发环境显示 */}
    {process.env.NODE_ENV === 'development' && (
      <div className="fixed bottom-4 right-4 bg-black/80 text-white px-4 py-2 rounded-lg text-sm z-5000">
        <p>预览模式: {previewMode === 'normal' ? '正常' : previewMode === 'fixed-top' ? '固定顶部' : '固定底部'}</p>
        {elementRect && (
          <>
            <p>元素高度: {elementRect.height.toFixed(0)}px</p>
            <p>元素宽度: {elementRect.width.toFixed(0)}px</p>
            <p>元素左侧位置: {elementRect.left.toFixed(0)}px</p>
          </>
        )}
      </div>
    )}
  </div>
  );
}

export default HomeConfigClient;
