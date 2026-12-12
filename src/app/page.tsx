import type { Metadata } from "next";
import Image from "next/image";
import { LazyImage } from "@/components/LazyImage";
import Link from "next/link";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "keway 可为AI美学 | 品牌数字门店",
  description: "让美学品牌的价值被看见",
};

const credentials = [
  ["FORTUNE 50", "全球50强企业研发团队"],
  ["TOP-TIER AI", "最新最顶尖AI模型支持"],
  ["EXPERT AESTHETICS TEAM", "专业形象美学团队打造"],
  ["EXCLUSIVE CONCIERGE", "专属陪伴式顾问服务"],
] as const;

const students = [
  {
    name: "小圆子",
    remark: "一线明星秀场造型师\n10W粉头部美学博主",
    avatar:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/avatars/1778938451223-xiaoyuanzi.jpg",
  },
  {
    name: "YIKO亦可",
    remark: "留美设计硕士\n熹见买手店主理人",
    avatar:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/avatars/1778938807071-yiko.jpg",
  },
  {
    name: "BQI国际美商学院",
    remark: "中国商业美学变现平台\nACIC国际认证考评机构",
    avatar:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/avatars/1770093726821-%E5%B9%B4%E4%BC%9A10.jpg",
  },
  {
    name: "派大欣",
    remark: "60W粉头部美学博主\n形象高定师理念首创者",
    avatar:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/avatars/1778939954802-pai.jpg",
  },
  {
    name: "戴利",
    remark: "GFA国际形象管理师\n私人定制服装设计师",
    avatar:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/avatars/1778940993787-%E6%88%B4%E8%8E%89.jpg",
  },
  {
    name: "Zoey",
    remark: "13年美妆造型师\n8年美妆培训讲师",
    avatar:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/avatars/1778938055876-zoey.jpg",
  },
] as const;

const products = [
  {
    title: "功能1：AI 形象风格诊断报告",
    cover:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/home/slides/1778928764849-%E6%8A%A5%E5%91%8A3.png",
    desc: "· 上传客户照片和信息，AI自动分析生成专业报告\n· 脸型轮廓、身材比例、风格定位、场合穿搭方案、服装配饰选择指南、色彩分析、妆发推荐\n· 顾问只需审核、修改确认即可\n· 内容丰富，可作为引流品，给客户提供高价值感",
  },
  {
    title: "功能2：AI试衣/AI发型",
    cover:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/home/slides/1778928820268-%E8%AF%95%E8%A1%A3%E6%9C%8D.png",
    desc: "· 一键给客户生成数字分身\n· 所有衣服一键试穿，支持上传自己的服装库\n· 还可以设置场合，让AI直接帮你推荐\n· 上百种发型一键换，短发还是长发？让客户亲眼看见，不用靠想象",
  },
  {
    title: "功能3：电子衣橱",
    cover:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/home/slides/1778930328796-%E8%A1%A3%E6%A9%B12.png",
    desc: "· 为每位客户建立专属衣橱，共享编辑\n· 衣橱单品一键入库，自动抠图\n· DIY搭配一键自动拼图排版、AI试穿，线上即可完成复杂的衣橱交付\n· 客户再也不说“不知道怎么搭”，你也可以持续推荐成交",
  },
  {
    title: "功能4：品牌主页+客户管理",
    cover:
      "https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com/home/slides/1778930486230-%E5%93%81%E7%89%8C.png",
    desc: "· 品牌专属主页，展示你的案例、证书、产品介绍\n· 线上课程、线下活动集中展示\n· 便捷电子合同签约、客户信息管理\n· 全方位提升品牌价值，打造高客单品牌",
  },
] as const;

const breakpoints = [
  ["VALUE ≠ PRICE", "// 想提高客单价，客户却觉得你不值钱"],
  ["EFFORT ≠ INCOME", "// 越努力越累，收入却有天花板"],
  ["SKILL ≠ PROOF", "// 再专业也没用，客户看不到效果"],
] as const;

const audiences = [
  ["JUNIOR / 新入行美学顾问", "专业数字门面建立信任，新手也能成交高客单"],
  ["SENIOR / 收入瓶颈期的形象顾问", "AI+系统提升3倍效率，收入直接翻倍"],
  [
    "DIRECTOR / 服装主理人",
    "从'买一件衣服试试'变成'包年形象管理服务'，人均消费升10倍",
  ],
] as const;

const socialLinks = [
  {
    name: "微信",
    handle: "官方微信号：hkoyoyo",
    href: "weixin://",
    iconClass: styles.weixin,
  },
  {
    name: "小红书",
    handle: "可为AI美学",
    href: "https://xhslink.com/m/7VTb3mJjQm",
    iconClass: styles.xiaohongshu,
  },
  {
    name: "视频号",
    handle: "可为AI美学",
    href: "https://xhslink.com/m/7VTb3mJjQm",
    iconClass: styles.shipinhao,
  },
  {
    name: "抖音",
    handle: "可为AI美学",
    href: "https://xhslink.com/m/7VTb3mJjQm",
    iconClass: styles.douyin,
  },
] as const;

const productHref = "#connect";

export default function RootPage() {
  return (
    <main className={styles.viewport}>
      <article className={styles.page}>
        <header className={styles.hero}>
          <Image
            src="https://2.z.wiki/autoupload/P9fMWrEzi18lXM6qMBFMfSfNcKcqEnRmcljopnyJoMs/20260321/oR6L/1280X1920/img_1774054952986.jpg"
            alt=""
            fill
            preload
            unoptimized
            fetchPriority="high"
            className={styles.heroImage}
          />
          <div className={styles.heroTopline}>KEWAY</div>
          <div className={styles.heroContent}>
            <h1 className={styles.heroTitle}>
              keway 可为AI美学
              <span>品牌数字门店</span>
            </h1>
            <div className={styles.heroDescRow}>
              <p className={styles.heroDesc}>&quot;让美学品牌的价值被看见&quot;</p>
            </div>
            <div className={styles.chips}>
              <span className={styles.chip}>打造奢侈品级线上品牌门店</span>
              <span className={styles.chip}>用 AI 构建美学服务新流程</span>
              <span className={styles.chip}>让美成为更高效、更赚钱的事业</span>
            </div>
            <div className={styles.heroActions}>
              <Link className={styles.loginButton} href="/login">
                进入管理后台
              </Link>
            </div>
          </div>
        </header>

        <section className={styles.section}>
          <div className={styles.moduleHead}>
            <span className={styles.eyebrow}>CREDENTIALS</span>
            <h2 className={styles.sectionTitle}>品牌资质</h2>
          </div>
          <div className={styles.credentials}>
            {credentials.map(([en, zh]) => (
              <article className={styles.credential} key={en}>
                <div>
                  <div className={styles.credentialEn}>{en}</div>
                  <div className={styles.credentialLine} />
                </div>
                <div className={styles.credentialZh}>{zh}</div>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.moduleHead}>
            <span className={styles.eyebrow}>EXCELLENT CASES</span>
            <h2 className={styles.sectionTitle}>优秀案例</h2>
          </div>
          <div className={styles.students}>
            {students.map((student) => (
              <article className={styles.student} key={student.name}>
                <LazyImage
                  className={styles.studentAvatar}
                  src={student.avatar}
                  alt={student.name}
                  width={76}
                  height={76}
                />
                <div className={styles.studentName}>{student.name}</div>
                <div className={styles.studentRemark}>{student.remark}</div>
              </article>
            ))}
          </div>
        </section>

        <section className={`${styles.section} ${styles.productsSection}`}>
          <div className={styles.moduleHead}>
            <span className={styles.eyebrow}>CLASSIC COURSE</span>
            <h2 className={styles.sectionTitle}>王牌产品</h2>
          </div>
          <div className={styles.stories}>
            {products.map((product) => (
              <article className={styles.story} key={product.title}>
                <div className={styles.storyCover}>
                  <LazyImage
                    src={product.cover}
                    alt={product.title}
                    width={480}
                    height={380}
                    sizes="(max-width: 520px) 88vw, (max-width: 760px) 320px, (max-width: 1120px) 42vw, 480px"
                  />
                </div>
                <div className={styles.storyBody}>
                  <h3 className={styles.storyTitle}>{product.title}</h3>
                  <p className={styles.storyDesc}>{product.desc}</p>
                  <a className={styles.storyLink} href={productHref}>
                    联系咨询
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={`${styles.section} ${styles.philosophy}`}>
          <div className={styles.breakHead}>
            <div className={styles.breakX}>×</div>
            <div className={styles.breakTitle}>BREAK THE CYCLE</div>
          </div>
          <div className={styles.breakList}>
            {breakpoints.map(([en, zh]) => (
              <div className={styles.breakItem} key={en}>
                <span className={styles.breakEn}>{en}</span>
                <span className={styles.breakZh}>{zh}</span>
              </div>
            ))}
          </div>

          <div className={styles.designed}>
            <span className={styles.designedTitle}>DESIGNED FOR YOU · 适合人群</span>
            <div className={styles.designedList}>
              {audiences.map(([main, extra]) => (
                <div className={styles.designedItem} key={main}>
                  <div className={styles.designedMain}>{main}</div>
                  <div className={styles.designedExtra}>{extra}</div>
                </div>
              ))}
            </div>
            <p className={styles.quote}>
              &quot;Style is not just what you wear,
              <br />
              it is how you define yourself to the world&quot;
            </p>
          </div>
        </section>

        <section className={`${styles.section} ${styles.connect}`} id="connect">
          <h2 className={styles.connectTitle}>LET&apos;S{`\n`}CONNECT.</h2>
          <p className={styles.connectSubtitle}>
            Daily inspiration for your aesthetics journey.
          </p>
          <div className={styles.connectList}>
            {socialLinks.map((link) => (
              <a className={styles.connectCard} href={link.href} key={link.name}>
                <div className={`${styles.connectIcon} ${link.iconClass}`} />
                <div>
                  <div className={styles.connectName}>{link.name}</div>
                  <div className={styles.connectHandle}>{link.handle}</div>
                </div>
                <div className={styles.connectAction}>→</div>
              </a>
            ))}
          </div>
        </section>

        <footer className={styles.footer}>
          可为AI美学 · 让美学品牌的价值被看见
        </footer>
      </article>
    </main>
  );
}
