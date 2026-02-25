export type HeroConfig = {
  backgroundImage: string;
  titles: string[];
  description: string;
  chips: string[];
  chipText?: string;
  buttonText?: string;
  buttonLink?: string;
};

export type BrandItem = {
  id: string;
  titleEn: string;
  titleZh: string;
};

export type StudentItem = {
  id: string;
  avatar: string;
  name: string;
  title?: string;
  remark: string;
  images?: string[];
  caseId?: string;
};

export type TextPair = {
  en: string;
  zh: string;
  extraZh?: string;
};

export type PhotoSlide = {
  id: string;
  image: string;
  caption?: string;
  title: string;
  description: string;
  buttonText?: string;
  buttonLink?: string;
};

export type CuratorButton = {
  id: string;
  platform: "weixin" | "xiaohongshu" | "shipinhao" | "duiyingshipinhao" | "douyin" | "weibo" | string;
  name: string;
  handle: string;
  url: string;
  enabled: boolean;
};

export type HomeConfig = {
  hero: HeroConfig;
  brands: { items: BrandItem[] };
  students: { items: StudentItem[] };
  photoWall: { slides: PhotoSlide[] };
  curators: { buttons: CuratorButton[] };
  breakCycle?: { items: TextPair[] };
  designedFor?: { items: TextPair[] };
  versionId?: string;
  created_at?: string;
  updated_at?: string;
};

export const defaultHomeConfig: HomeConfig = {
  hero: {
    backgroundImage: "",
    titles: [""],
    description: "",
    chips: [],
    chipText: "",
    buttonText: "",
    buttonLink: "",
  },
  brands: { items: [] },
  students: { items: [] },
  photoWall: { slides: [] },
  curators: { buttons: [] },
  breakCycle: { items: [] },
  designedFor: { items: [] },
};
