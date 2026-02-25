import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import "@/styles/select.css";

const grotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "KEWAY∞",
  description:
    "基于 Next.js + Supabase + 腾讯云点播的个人化课程上传和管理工具",
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className={`min-h-screen bg-surface antialiased ${grotesk.className}`}>
        <div className="app-shell">
          <div className="app-shell__glow" />
          <div className="app-shell__grid" />
          {children}
        </div>
      </body>
    </html>
  );
}
