"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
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

type FeaturedProductSource = "course" | "activity";

type FeaturedProductOption = {
  id: string;
  title: string;
  description: string;
  image: string | null;
  buttonLink: string;
};

type PublishedActivityOption = {
  id: string;
  title: string;
  description: string;
  cover_url: string | null;
  jump_url: string;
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

const formatActivityDate = (startAt?: string | null, endAt?: string | null) => {
  const start = typeof startAt === "string" ? startAt.slice(0, 10) : "";
  const end = typeof endAt === "string" ? endAt.slice(0, 10) : "";
  if (start && end) return start === end ? start : `${start} - ${end}`;
  return start || end || "";
};

const buildActivitySummary = (startAt?: string | null, endAt?: string | null, location?: string | null) => {
  const parts = [formatActivityDate(startAt, endAt), typeof location === "string" ? location.trim() : ""].filter(Boolean);
  return parts.join(" · ");
};

const getCourseDetailLink = (courseId: string) => `/pages/courses/player?courseId=${courseId}`;
const getActivityDetailLink = (activityId: string) => `/pages/community/community?activityId=${activityId}`;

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

function ConfigModuleCard({ children }: { children: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-[30px] bg-[linear-gradient(135deg,rgba(255,255,255,0.12),rgba(255,255,255,0.03)_45%,rgba(244,114,182,0.12))] p-[1px] shadow-[0_24px_70px_rgba(2,6,23,0.32)]">
      <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent" />
      <div className="pointer-events-none absolute left-0 top-7 h-14 w-1 rounded-r-full bg-gradient-to-b from-rose-300 via-fuchsia-400 to-transparent opacity-90" />
      <div className="relative rounded-[29px] bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.12),transparent_32%),linear-gradient(180deg,rgba(15,23,42,0.96),rgba(15,23,42,0.88))] p-6 md:p-7">
        {children}
      </div>
    </div>
  );
}

function ConfigSubCard({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[24px] bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(255,255,255,0.025))] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_18px_38px_rgba(2,6,23,0.2)] backdrop-blur-sm">
      {children}
    </div>
  );
}

function ConfigModuleHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="space-y-1">
      <p className="text-[10px] uppercase tracking-[0.26em] text-white/35">{eyebrow}</p>
      <h3 className="text-[17px] font-semibold text-white">{title}</h3>
    </div>
  );
}

const moduleToggleButtonClassName =
  "rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-white/65 transition hover:bg-white/[0.07] hover:text-white";
const moduleActionButtonClassName =
  "rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs text-white/72 transition hover:bg-white/[0.07] hover:text-white disabled:opacity-50";
const moduleSecondaryButtonClassName =
  "rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-xs text-white/68 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white disabled:opacity-50";
const moduleDangerButtonClassName =
  "rounded-xl border border-rose-400/20 bg-rose-500/[0.05] px-3 py-2 text-xs text-rose-100 transition hover:bg-rose-500/[0.12] disabled:opacity-50";
const editorFieldClassName =
  "w-full rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3 text-sm text-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] outline-none transition placeholder:text-white/30 focus:border-fuchsia-400/40 focus:bg-white/[0.06]";
const editorTextareaClassName = `${editorFieldClassName} min-h-[112px] resize-y`;
const editorSelectClassName = `${editorFieldClassName} appearance-none bg-[rgba(15,23,42,0.72)] pr-10`;
const editorHintCardClassName =
  "rounded-2xl bg-[linear-gradient(180deg,rgba(255,255,255,0.05),rgba(255,255,255,0.02))] px-4 py-3 text-xs text-white/62 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]";
const editorListPanelClassName =
  "mt-3 max-h-64 overflow-auto rounded-2xl bg-[linear-gradient(180deg,rgba(2,6,23,0.22),rgba(2,6,23,0.12))] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]";

export function HomeConfigClient() {
  const [config, setConfig] = useState<HomeConfig>(ensureDefaults(defaultHomeConfig));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const previewInnerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccessVisible, setSaveSuccessVisible] = useState(false);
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
  const [publishedActivityOptions, setPublishedActivityOptions] = useState<PublishedActivityOption[]>([]);
  const [publishedActivityLoading, setPublishedActivityLoading] = useState(false);
  const [publishedActivityError, setPublishedActivityError] = useState<string | null>(null);
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0);
  const [featuredProductSource, setFeaturedProductSource] = useState<FeaturedProductSource>("course");
  const [selectedProductId, setSelectedProductId] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const fetchAll = async () => {
      setLoading(true);
      try {
        const [meRes, cfgRes, verRes] = await Promise.all([
          fetch("/api/auth/me", { cache: "no-store", signal: controller.signal })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch("/api/home/config", { cache: "no-store", signal: controller.signal })
            .then((r) => r.json())
            .catch(() => ({ data: null })),
          fetch("/api/home/versions", { cache: "no-store", signal: controller.signal })
            .then((r) => (r.ok ? r.json() : { data: [] }))
            .catch(() => ({ data: [] })),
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
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "加载失败");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
    fetchAll();

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!sessionUser?.userId) return;

    const controller = new AbortController();
    const loadOnshowCourses = async () => {
      setOnshowCourseError(null);
      setOnshowCourseLoading(true);
      try {
        const res = await fetch("/api/courses?onshow=true", {
          cache: "no-store",
          signal: controller.signal,
        });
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

        if (controller.signal.aborted) return;
        setOnshowCourseOptions(normalized);
      } catch (err) {
        if (controller.signal.aborted) return;
        setOnshowCourseOptions([]);
        setOnshowCourseError(err instanceof Error ? err.message : "加载课程失败");
      } finally {
        if (!controller.signal.aborted) setOnshowCourseLoading(false);
      }
    };

    const loadPublishedActivities = async () => {
      setPublishedActivityError(null);
      setPublishedActivityLoading(true);
      try {
        const res = await fetch("/api/activity/list", {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          const message = typeof payload?.error === "string" ? payload.error : "加载圈子活动失败";
          throw new Error(message);
        }
        const list = Array.isArray(payload?.data) ? payload.data : [];
        const normalized: PublishedActivityOption[] = list
          .filter((item: any) => item?.status === "published")
          .map((item: any) => ({
            id: typeof item?.id === "string" ? item.id : "",
            title: typeof item?.title === "string" ? item.title : "",
            description: buildActivitySummary(item?.start_at, item?.end_at, item?.location),
            cover_url: typeof item?.cover_url === "string" ? item.cover_url : null,
            jump_url: typeof item?.jump_url === "string" ? item.jump_url : "",
          }))
          .filter((item: PublishedActivityOption) => !!item.id);

        if (controller.signal.aborted) return;
        setPublishedActivityOptions(normalized);
      } catch (err) {
        if (controller.signal.aborted) return;
        setPublishedActivityOptions([]);
        setPublishedActivityError(err instanceof Error ? err.message : "加载圈子活动失败");
      } finally {
        if (!controller.signal.aborted) setPublishedActivityLoading(false);
      }
    };

    void Promise.all([loadOnshowCourses(), loadPublishedActivities()]);
    return () => {
      controller.abort();
    };
  }, [sessionUser?.userId]);

  useEffect(() => {
    const maxIndex = Math.max(0, config.photoWall.slides.length - 1);
    setSelectedSlideIndex((prev) => Math.min(prev, maxIndex));
  }, [config.photoWall.slides.length]);

  const featuredProductOptions = useMemo<FeaturedProductOption[]>(
    () =>
      featuredProductSource === "course"
        ? onshowCourseOptions.map((course) => ({
          id: course.course_id,
          title: course.title,
          description: course.description,
          image: course.cover_image,
          buttonLink: getCourseDetailLink(course.course_id),
        }))
        : publishedActivityOptions.map((activity) => ({
          id: activity.id,
          title: activity.title,
          description: activity.description,
          image: activity.cover_url,
          buttonLink: getActivityDetailLink(activity.id),
        })),
    [featuredProductSource, onshowCourseOptions, publishedActivityOptions],
  );

  const featuredProductLoading = featuredProductSource === "course" ? onshowCourseLoading : publishedActivityLoading;
  const featuredProductError = featuredProductSource === "course" ? onshowCourseError : publishedActivityError;
  const selectedFeaturedProduct = featuredProductOptions.find((item) => item.id === selectedProductId) || null;

  useEffect(() => {
    setSelectedProductId((prev) => (prev && featuredProductOptions.some((item) => item.id === prev) ? prev : ""));
  }, [featuredProductOptions]);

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
    if (featuredProductSource === "course") {
      setOnshowCourseError(null);
    } else {
      setPublishedActivityError(null);
    }
    if (config.photoWall.slides.length === 0) {
      if (featuredProductSource === "course") {
        setOnshowCourseError("请先新增卡片");
      } else {
        setPublishedActivityError("请先新增卡片");
      }
      return;
    }
    const slide = config.photoWall.slides[selectedSlideIndex];
    if (!slide) {
      if (featuredProductSource === "course") {
        setOnshowCourseError("请选择要填充的卡片");
      } else {
        setPublishedActivityError("请选择要填充的卡片");
      }
      return;
    }
    const product = featuredProductOptions.find((item) => item.id === selectedProductId);
    if (!product) {
      if (featuredProductSource === "course") {
        setOnshowCourseError("请选择课程");
      } else {
        setPublishedActivityError("请选择圈子活动");
      }
      return;
    }
    updateSlides(
      config.photoWall.slides.map((s, idx) =>
        idx === selectedSlideIndex
          ? {
            ...s,
            image: product.image || "",
            title: product.title || "",
            description: product.description || "",
            buttonLink: product.buttonLink || "",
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
        remark: "",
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
      setSaveSuccessVisible(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!saveSuccessVisible) return;
    const timer = window.setTimeout(() => {
      setSaveSuccessVisible(false);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [saveSuccessVisible]);

  const handleReset = () => {
    if (confirm("确定恢复默认配置？")) {
      setConfig(ensureDefaults(defaultHomeConfig));
    }
  };

  const toggleSection = (key: keyof typeof collapsed) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const previewConfig = useDeferredValue(config);
  const heroTitles = previewConfig.hero.titles.filter(Boolean);
  const brandItems = previewConfig.brands.items.slice(0, 6);
  const students = previewConfig.students.items;
  const slides = previewConfig.photoWall.slides;
  const editorCurators = useMemo(() => normalizeCurators(config.curators.buttons || []), [config.curators.buttons]);
  const curators = useMemo(
    () => normalizeCurators(previewConfig.curators.buttons || []).filter((c) => c.enabled),
    [previewConfig.curators.buttons],
  );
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

  // JavaScript 吸顶逻辑（规避 CSS sticky 被祖先 backdrop-filter 等属性阻断的问题）
  useEffect(() => {
    const container = previewContainerRef.current;
    const preview = previewInnerRef.current;
    if (!container || !preview) return;

    const rootStyles = getComputedStyle(document.documentElement);
    const topbarHeight = parseFloat(rootStyles.getPropertyValue('--topbar-height')) || 64;
    const gap = 16; // 1rem
    const stickyTop = topbarHeight + gap;

    let ticking = false;
    const update = () => {
      const containerRect = container.getBoundingClientRect();
      const maxH = window.innerHeight - stickyTop - gap;
      const previewH = Math.min(preview.scrollHeight, maxH);

      // 还没滚到吸顶位置
      if (containerRect.top >= stickyTop) {
        preview.style.position = 'relative';
        preview.style.top = '0';
        preview.style.bottom = '';
        preview.style.width = '';
        preview.style.maxHeight = `${maxH}px`;
        return;
      }

      // 已滚过底部边界
      if (containerRect.bottom <= stickyTop + previewH) {
        preview.style.position = 'absolute';
        preview.style.top = 'auto';
        preview.style.bottom = '0';
        preview.style.width = `${containerRect.width}px`;
        preview.style.maxHeight = `${maxH}px`;
        return;
      }

      // 吸顶区域
      preview.style.position = 'fixed';
      preview.style.top = `${stickyTop}px`;
      preview.style.bottom = '';
      preview.style.width = `${containerRect.width}px`;
      preview.style.maxHeight = `${maxH}px`;
    };

    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => { update(); ticking = false; });
        ticking = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [loading]);

  if (loading) {
    return <div className="glass-panel shadow-border p-5 text-sm text-muted">加载中...</div>;
  }

  return (
    <div className="space-y-4">
      {saveSuccessVisible && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-sm rounded-2xl border border-emerald-400/30 bg-slate-900 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-2xl text-emerald-300">
              ✓
            </div>
            <h3 className="mt-4 text-lg font-semibold text-white">保存成功</h3>
            <p className="mt-2 text-sm text-white/70">官网参数配置已成功保存。</p>
            <button
              type="button"
              className="mt-5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-400"
              onClick={() => setSaveSuccessVisible(false)}
            >
              知道了
            </button>
          </div>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">
          {error}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[440px_1fr]">
        <div className="space-y-8">
          <section className="glass-panel shadow-border space-y-12 p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">配置项</h2>
                <p className="text-xs text-muted hidden">功能与 home-config.vue 对齐</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className={moduleActionButtonClassName}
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
            <ConfigModuleCard>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    className={moduleToggleButtonClassName}
                    onClick={() => toggleSection("hero")}
                  >
                    {collapsed.hero ? "展开" : "收起"}
                  </button>
                  <ConfigModuleHeading eyebrow="01 / Hero" title="头图模块" />
                </div>
                <button
                  className={moduleActionButtonClassName}
                  onClick={() => openFilePicker({ type: "hero" })}
                >
                  更换背景图
                </button>
              </div>
              {!collapsed.hero && (
                <div className="mt-7 space-y-7">
                  <div className={editorHintCardClassName}>
                    当前背景：{config.hero.backgroundImage ? "已上传" : "未上传"}（支持粘贴 URL）
                  </div>
                  <input
                    className={editorFieldClassName}
                    placeholder="背景图 URL"
                    value={config.hero.backgroundImage}
                    onChange={(e) => updateHeroField("backgroundImage", e.target.value)}
                  />
                  <div className="space-y-2">
                    <p className="text-xs text-muted">标题（可多行）</p>
                    {config.hero.titles.map((title, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          className={editorFieldClassName}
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
                          className={moduleDangerButtonClassName}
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
                      className={moduleSecondaryButtonClassName}
                      onClick={() => updateHeroField("titles", [...config.hero.titles, ""])}
                    >
                      新增标题
                    </button>
                  </div>

                  <textarea
                    className={editorTextareaClassName}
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
                          className={editorFieldClassName}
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
                          className={moduleDangerButtonClassName}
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
                      className={moduleSecondaryButtonClassName}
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
            </ConfigModuleCard>

            {/* 品牌模块 */}
            <ConfigModuleCard>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    className={moduleToggleButtonClassName}
                    onClick={() => toggleSection("brands")}
                  >
                    {collapsed.brands ? "展开" : "收起"}
                  </button>
                  <ConfigModuleHeading eyebrow="02 / Brand" title="品牌模块" />
                </div>
                <button
                  className={moduleActionButtonClassName}
                  onClick={() => updateBrands([...config.brands.items, { id: genId("brand"), titleEn: "", titleZh: "" }])}
                  disabled={config.brands.items.length >= 6}
                >
                  新增品牌位
                </button>
              </div>
              {!collapsed.brands && (
                <div className="mt-7 space-y-7">
                  {config.brands.items.map((brand, idx) => (
                    <ConfigSubCard key={brand.id || idx}>
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-white">品牌位 {idx + 1}</p>
                        <button
                          className={moduleDangerButtonClassName}
                          onClick={() => updateBrands(config.brands.items.filter((_, i) => i !== idx))}
                        >
                          删除
                        </button>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3">
                        <input
                          className={editorFieldClassName}
                          placeholder="英文标题"
                          value={brand.titleEn}
                          onChange={(e) =>
                            updateBrands(
                              config.brands.items.map((b, i) => (i === idx ? { ...b, titleEn: e.target.value } : b)),
                            )
                          }
                        />
                        <input
                          className={editorFieldClassName}
                          placeholder="中文标题"
                          value={brand.titleZh}
                          onChange={(e) =>
                            updateBrands(
                              config.brands.items.map((b, i) => (i === idx ? { ...b, titleZh: e.target.value } : b)),
                            )
                          }
                        />
                      </div>
                    </ConfigSubCard>
                  ))}
                </div>
              )}
            </ConfigModuleCard>

            {/* 优秀学员 */}
            <ConfigModuleCard>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    className={moduleToggleButtonClassName}
                    onClick={() => toggleSection("students")}
                  >
                    {collapsed.students ? "展开" : "收起"}
                  </button>
                  <ConfigModuleHeading eyebrow="03 / Student" title="优秀学员" />
                </div>
                <button
                  className={moduleActionButtonClassName}
                  onClick={() =>
                    updateStudents([...config.students.items, { id: genId("stu"), avatar: "", name: "", remark: "" }])
                  }
                >
                  新增学员
                </button>
              </div>
              {!collapsed.students && (
                <div className="mt-7 space-y-7">
                  <ConfigSubCard>
                    <p className="text-xs text-muted">检索已发布案例（仅当前账号）</p>
                    <div className="mt-3 flex items-center gap-3">
                      <input
                        className={editorFieldClassName}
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
                        className={`shrink-0 ${moduleSecondaryButtonClassName}`}
                        onClick={searchStudentCases}
                        disabled={studentCaseSearching}
                      >
                        {studentCaseSearching ? "搜索中..." : "搜索"}
                      </button>
                    </div>
                    {studentCaseSearchError && (
                      <div className="mt-3 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-100">
                        {studentCaseSearchError}
                      </div>
                    )}
                    {studentCaseResults.length > 0 && (
                      <div className={editorListPanelClassName}>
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
                  </ConfigSubCard>
                  {config.students.items.map((stu, idx) => (
                    <ConfigSubCard key={stu.id || idx}>
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-white">学员 {idx + 1}</p>
                        <div className="flex items-center gap-2">
                          <button
                            className={moduleSecondaryButtonClassName}
                            onClick={() => openFilePicker({ type: "student", index: idx })}
                          >
                            上传头像
                          </button>
                          <button
                            className={moduleDangerButtonClassName}
                            onClick={() => updateStudents(config.students.items.filter((_, i) => i !== idx))}
                          >
                            删除
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-col gap-4">
                        <div className="flex items-center gap-3">
                          <div className="shrink-0 rounded-2xl bg-white/[0.04] p-4 text-center text-xs text-muted">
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
                              className={editorFieldClassName}
                              placeholder="姓名"
                              value={stu.name}
                              onChange={(e) =>
                                updateStudents(
                                  config.students.items.map((s, i) => (i === idx ? { ...s, name: e.target.value } : s)),
                                )
                              }
                            />
                            <textarea
                              className={`${editorTextareaClassName} resize-none`}
                              placeholder="文本内容（支持多行）"
                              rows={3}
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
                          </div>
                        </div>
                      </div>
                    </ConfigSubCard>
                  ))}
                </div>
              )}
            </ConfigModuleCard>

            {/* 王牌产品模块 */}
            <ConfigModuleCard>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    className={moduleToggleButtonClassName}
                    onClick={() => toggleSection("photoWall")}
                  >
                    {collapsed.photoWall ? "展开" : "收起"}
                  </button>
                  <ConfigModuleHeading eyebrow="04 / Product" title="王牌产品" />
                </div>
                <button
                  className={moduleActionButtonClassName}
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
                <div className="mt-7 space-y-7">
                  <ConfigSubCard>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white">从配置内容填充卡片</p>
                      <p className="text-xs text-muted">
                        {featuredProductLoading
                          ? "加载中..."
                          : `可选${featuredProductSource === "course" ? "课程" : "圈子活动"}：${featuredProductOptions.length} 个`}
                      </p>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <select
                        className={editorSelectClassName}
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
                        className={editorSelectClassName}
                        value={featuredProductSource}
                        onChange={(e) => setFeaturedProductSource(e.target.value as FeaturedProductSource)}
                      >
                        <option value="course">课程</option>
                        <option value="activity">圈子活动</option>
                      </select>
                      <select
                        className={editorSelectClassName}
                        value={selectedProductId}
                        onChange={(e) => setSelectedProductId(e.target.value)}
                        disabled={featuredProductLoading || featuredProductOptions.length === 0}
                      >
                        {featuredProductOptions.length === 0 ? (
                          <option value="">
                            {featuredProductLoading
                              ? `加载${featuredProductSource === "course" ? "课程" : "圈子活动"}中...`
                              : `暂无可选${featuredProductSource === "course" ? "课程（仅显示已上架课程）" : "圈子活动（仅显示已发布活动）"}`}
                          </option>
                        ) : (
                          <>
                            <option value="" disabled>
                              {featuredProductSource === "course" ? "请选择课程" : "请选择圈子活动"}
                            </option>
                            {featuredProductOptions.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.title || item.id}
                              </option>
                            ))}
                          </>
                        )}
                      </select>
                      <button
                        className={moduleSecondaryButtonClassName}
                        onClick={applyCourseToSlide}
                        disabled={featuredProductLoading || config.photoWall.slides.length === 0 || !selectedProductId}
                        type="button"
                      >
                        应用到卡片
                      </button>
                    </div>
                    {selectedFeaturedProduct && (
                      <div className={`${editorHintCardClassName} mt-3`}>
                        <p className="text-[11px] text-muted">自动生成跳转链接</p>
                        <p className="mt-1 break-all font-mono text-xs text-white/80">{selectedFeaturedProduct.buttonLink || "未生成"}</p>
                      </div>
                    )}
                    {featuredProductError && <p className="mt-2 text-xs text-red-200">{featuredProductError}</p>}
                    {!featuredProductError && featuredProductOptions.length === 0 && !featuredProductLoading && (
                      <p className="mt-2 text-xs text-muted">
                        {featuredProductSource === "course"
                          ? "提示：请先在“课程管理”里将课程设置为上架（onshow=true）。"
                          : "提示：请先在“圈子活动”里将活动状态设置为已发布（published）。"}
                      </p>
                    )}
                  </ConfigSubCard>
                  {config.photoWall.slides.map((slide, idx) => (
                    <ConfigSubCard key={slide.id || idx}>
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-white">卡片 {idx + 1}</p>
                        <div className="flex items-center gap-2">
                          <button
                            className={moduleSecondaryButtonClassName}
                            onClick={() => openFilePicker({ type: "slide", index: idx })}
                          >
                            上传封面
                          </button>
                          {config.photoWall.slides.length > 1 && (
                            <button
                              className={moduleDangerButtonClassName}
                              onClick={() => updateSlides(config.photoWall.slides.filter((_, i) => i !== idx))}
                            >
                              删除
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3">
                        <input
                          className={editorFieldClassName}
                          placeholder="标题"
                          value={slide.title}
                          onChange={(e) =>
                            updateSlides(config.photoWall.slides.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)))
                          }
                        />
                        <textarea
                          className={editorTextareaClassName}
                          placeholder="简介"
                          value={slide.description}
                          onChange={(e) =>
                            updateSlides(config.photoWall.slides.map((s, i) => (i === idx ? { ...s, description: e.target.value } : s)))
                          }
                        />
                        <input
                          className={editorFieldClassName}
                          placeholder="按钮文案（可选）"
                          value={slide.buttonText || ""}
                          onChange={(e) =>
                            updateSlides(config.photoWall.slides.map((s, i) => (i === idx ? { ...s, buttonText: e.target.value } : s)))
                          }
                        />
                        <input
                          className={editorFieldClassName}
                          placeholder="按钮链接（可选）"
                          value={slide.buttonLink || ""}
                          onChange={(e) =>
                            updateSlides(config.photoWall.slides.map((s, i) => (i === idx ? { ...s, buttonLink: e.target.value } : s)))
                          }
                        />
                        <div className={editorHintCardClassName}>
                          {slide.image ? (
                            <div className="relative h-32 w-full overflow-hidden rounded-lg">
                              <Image src={slide.image} alt="slide" fill className="object-cover" unoptimized />
                            </div>
                          ) : (
                            "未上传封面"
                          )}
                        </div>
                      </div>
                    </ConfigSubCard>
                  ))}
                </div>
              )}
            </ConfigModuleCard>

            {/* 模块五文案 */}
            <ConfigModuleCard>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    className={moduleToggleButtonClassName}
                    onClick={() => toggleSection("mod5")}
                  >
                    {collapsed.mod5 ? "展开" : "收起"}
                  </button>
                  <ConfigModuleHeading eyebrow="05 / Copy" title="模块五文案" />
                </div>
              </div>
              {!collapsed.mod5 && (
                <div className="mt-6 space-y-7">
                  <div className="space-y-5">
                    <p className="text-sm font-semibold text-white">BREAK THE CYCLE（中英文对）</p>
                    {(config.breakCycle?.items || []).map((item, idx) => (
                      <ConfigSubCard key={idx}>
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-white">文案 {idx + 1}</p>
                          <button
                            className={moduleDangerButtonClassName}
                            style={{ borderColor: "var(--border)" }}
                            onClick={() => updateBreakCycle((config.breakCycle?.items || []).filter((_, i) => i !== idx))}
                          >
                            删除
                          </button>
                        </div>
                        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                          <input
                            className={editorFieldClassName}
                            style={{ borderColor: "var(--border)" }}
                            placeholder="英文"
                            value={item.en}
                            onChange={(e) =>
                              updateBreakCycle((config.breakCycle?.items || []).map((it, i) => (i === idx ? { ...it, en: e.target.value } : it)))
                            }
                          />
                          <input
                            className={editorFieldClassName}
                            style={{ borderColor: "var(--border)" }}
                            placeholder="中文"
                            value={item.zh}
                            onChange={(e) =>
                              updateBreakCycle((config.breakCycle?.items || []).map((it, i) => (i === idx ? { ...it, zh: e.target.value } : it)))
                            }
                          />
                        </div>
                      </ConfigSubCard>
                    ))}
                    <button
                      className={moduleSecondaryButtonClassName}
                      onClick={() => updateBreakCycle([...(config.breakCycle?.items || []), { en: "", zh: "" }])}
                    >
                      新增文案
                    </button>
                  </div>

                  <div className="space-y-5">
                    <p className="text-sm font-semibold text-white">DESIGNED FOR（中英文对，可选补充）</p>
                    {(config.designedFor?.items || []).map((item, idx) => (
                      <ConfigSubCard key={idx}>
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-white">人群 {idx + 1}</p>
                          <button
                            className={moduleDangerButtonClassName}
                            style={{ borderColor: "var(--border)" }}
                            onClick={() => updateDesignedFor((config.designedFor?.items || []).filter((_, i) => i !== idx))}
                          >
                            删除
                          </button>
                        </div>
                        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                          <input
                            className={editorFieldClassName}
                            style={{ borderColor: "var(--border)" }}
                            placeholder="英文"
                            value={item.en}
                            onChange={(e) =>
                              updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, en: e.target.value } : it)))
                            }
                          />
                          <input
                            className={editorFieldClassName}
                            style={{ borderColor: "var(--border)" }}
                            placeholder="中文"
                            value={item.zh}
                            onChange={(e) =>
                              updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, zh: e.target.value } : it)))
                            }
                          />
                          <input
                            className={editorFieldClassName}
                            style={{ borderColor: "var(--border)" }}
                            placeholder="补充中文说明（可选）"
                            value={item.extraZh || ""}
                            onChange={(e) =>
                              updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, extraZh: e.target.value } : it)))
                            }
                          />
                        </div>
                      </ConfigSubCard>
                    ))}
                    <button
                      className={moduleSecondaryButtonClassName}
                      onClick={() => updateDesignedFor([...(config.designedFor?.items || []), { en: "", zh: "", extraZh: "" }])}
                    >
                      新增人群
                    </button>
                  </div>
                </div>
              )}
            </ConfigModuleCard>

            {/* 主理人模块 */}
            <ConfigModuleCard>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    className={moduleToggleButtonClassName}
                    onClick={() => toggleSection("curators")}
                  >
                    {collapsed.curators ? "展开" : "收起"}
                  </button>
                  <ConfigModuleHeading eyebrow="06 / Curator" title="主理人模块" />
                </div>
              </div>
              {!collapsed.curators && (
                <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
                  {editorCurators.map((btn, idx) => (
                    <ConfigSubCard key={btn.id || idx}>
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
                        className={`${editorFieldClassName} mt-3`}
                        placeholder="展示昵称"
                        value={btn.name}
                        onChange={(e) =>
                          updateCurators(
                            config.curators.buttons.map((b) => (b.platform === btn.platform ? { ...b, name: e.target.value } : b)),
                          )
                        }
                      />
                      <input
                        className={`${editorFieldClassName} mt-3`}
                        placeholder="账号/Handle"
                        value={btn.handle}
                        onChange={(e) =>
                          updateCurators(
                            config.curators.buttons.map((b) => (b.platform === btn.platform ? { ...b, handle: e.target.value } : b)),
                          )
                        }
                      />
                      <input
                        className={`${editorFieldClassName} mt-3`}
                        placeholder="跳转链接"
                        value={btn.url}
                        onChange={(e) =>
                          updateCurators(
                            config.curators.buttons.map((b) => (b.platform === btn.platform ? { ...b, url: e.target.value } : b)),
                          )
                        }
                      />
                    </ConfigSubCard>
                  ))}
                </div>
              )}
            </ConfigModuleCard>
          </section>

          {/* 模块五文案 */}
          <section className="glass-panel shadow-border p-4 hidden">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  className={moduleSecondaryButtonClassName}
                  onClick={() => toggleSection("hero")}
                >
                  {collapsed.hero ? "展开" : "收起"}
                </button>
                <h3 className="text-base font-semibold text-white">模块五文案</h3>
              </div>
            </div>
            {!collapsed.mod5 && (
              <div className="mt-6 space-y-7">
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-white">BREAK THE CYCLE（中英文对）</p>
                  {(config.breakCycle?.items || []).map((item, idx) => (
                    <div key={idx} className="rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-white">文案 {idx + 1}</p>
                        <button
                          className={moduleSecondaryButtonClassName}
                          onClick={() => updateBreakCycle((config.breakCycle?.items || []).filter((_, i) => i !== idx))}
                        >
                          删除
                        </button>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        <input
                          className={editorFieldClassName}
                          placeholder="英文"
                          value={item.en}
                          onChange={(e) =>
                            updateBreakCycle((config.breakCycle?.items || []).map((it, i) => (i === idx ? { ...it, en: e.target.value } : it)))
                          }
                        />
                        <input
                          className={editorFieldClassName}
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
                    className={moduleSecondaryButtonClassName}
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
                          className={moduleSecondaryButtonClassName}
                          onClick={() => updateDesignedFor((config.designedFor?.items || []).filter((_, i) => i !== idx))}
                        >
                          删除
                        </button>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                        <input
                          className={editorFieldClassName}
                          placeholder="英文"
                          value={item.en}
                          onChange={(e) =>
                            updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, en: e.target.value } : it)))
                          }
                        />
                        <input
                          className={editorFieldClassName}
                          placeholder="中文"
                          value={item.zh}
                          onChange={(e) =>
                            updateDesignedFor((config.designedFor?.items || []).map((it, i) => (i === idx ? { ...it, zh: e.target.value } : it)))
                          }
                        />
                        <input
                          className={editorFieldClassName}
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
                    className={moduleSecondaryButtonClassName}
                    style={{ borderColor: "var(--border)" }}
                    onClick={() => updateDesignedFor([...(config.designedFor?.items || []), { en: "", zh: "", extraZh: "" }])}
                  >
                    新增人群
                  </button>
                </div>
              </div>
            )}
          </section>

          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFileChange}
            onClick={(e) => (e.currentTarget.value = "")}
          />
          <section className="glass-panel shadow-border space-y-6 p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">预存配置管理</h2>
                <p className="text-xs text-muted hidden">来自 home_config_versions，可一键应用或删除</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  className={editorFieldClassName}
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
                      const list = await fetch("/api/home/versions", { cache: "no-store" }).then((r) => r.json());
                      setVersions(Array.isArray(list.data) ? list.data : []);
                    } catch (e) {
                      setError("创建版本失败");
                    }
                  }}
                >
                  创建版本
                </button>
                <button
                  className={moduleSecondaryButtonClassName}
                  onClick={async () => {
                    try {
                      const res = await fetch("/api/home/versions", { cache: "no-store" });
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
                <div
                  key={v.id}
                  className="rounded-[22px] bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(255,255,255,0.025))] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_12px_28px_rgba(2,6,23,0.16)]"
                >
                  <p className="text-sm font-semibold text-white">版本 {String(v.id).slice(0, 8)}</p>
                  <p className="text-[11px] text-muted">{new Date(v.created_at).toLocaleString()}</p>
                  {v.note ? <p className="mt-1 text-xs text-muted">{v.note}</p> : null}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      className="btn-primary px-3 py-1 text-xs"
                      onClick={async () => {
                        try {
                          const res = await fetch(`/api/home/versions/${v.id}/apply`, { method: "POST" });
                          if (!res.ok) throw new Error("应用失败");
                          const r = await fetch("/api/home/config", { cache: "no-store" });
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
                      className={moduleDangerButtonClassName}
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
        </div>

        {/* 预览 - 使用 JS 吸顶 */}
        <div ref={previewContainerRef} style={{ position: 'relative', alignSelf: 'stretch' }}>
          <div
            ref={previewInnerRef}
            className="glass-panel shadow-border p-4"
            style={{
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4 shrink-0">
              <div>
                <h2 className="text-lg font-semibold text-white">小程序预览</h2>
                <p className="text-sm text-white hidden">复刻 landing.vue 布局与动效</p>
              </div>
              <span className={moduleSecondaryButtonClassName}>
                设备：微信小程序
              </span>
            </div>
            <div
              className="flex items-start justify-center overflow-y-auto p-4 flex-1 min-h-0"
              style={{
                background: "linear-gradient(145deg, rgba(255,255,255,0.03), rgba(0,0,0,0.18))",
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
                    <div className="px-5 pt-10 space-y-3">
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
                              <p className="text-xs text-white/60 whitespace-pre-wrap mt-1">{(stu as any).remark || "内容"}</p>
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
                    <div className="px-5 space-y-4">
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
                    <div className="px-5 space-y-3">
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
          </div>
        </div>
      </div>

    </div>
  );
}

export default HomeConfigClient;
