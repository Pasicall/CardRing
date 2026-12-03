import type { Metadata, Viewport } from "next"
import {
  Orbitron,
  Inter,
  Noto_Serif_SC,
  Cinzel,
} from "next/font/google"
import localFont from "next/font/local"
import { CARDS } from "@/data/solarTermCards"
import "./globals.css"

/* ===== 字体配置 ===== */
const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
  display: "swap",
})

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
})

/* ===== 美化方案 P0-A · 中文/神秘学字体 ===== */
const notoSerifSC = Noto_Serif_SC({
  variable: "--font-noto-serif-sc",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
})

// 毛笔字体子集包含当前二十四节气标题用字。
const maShanZheng = localFont({
  src: "./fonts/ma-shan-zheng-solar-terms.ttf",
  variable: "--font-ma-shan-zheng",
  weight: "400",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
})

/* 正文中文按 §7 保底方案退回系统栈: CSS font-stack 仍声明 "Noto Sans SC",
   已安装该字体的系统原生启用, 未安装则回落系统默认(免去 ~200 个切片下载) */

const cinzel = Cinzel({
  variable: "--font-cinzel-next",
  subsets: ["latin"],
  weight: ["600"],
  display: "swap",
})

/* ===== 移动端视口（审计 P2）: 刘海屏 safe-area 全覆盖 + 浏览器主题色 ===== */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0a1a",
}

/* ===== SEO / 社交元数据 ===== */
const galleryName = "廿四有声"
const galleryTitle = `${galleryName} · 二十四节气卡片画廊`
const galleryDescription = "沿着春夏秋冬浏览二十四节气卡片，翻开牌面，欣赏每个节气的画面。"
const productionDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL
const siteUrl = process.env.NEXT_PUBLIC_APP_URL
  || (productionDomain ? `https://${productionDomain}` : "https://cybertarot.vercel.app")
const coverCard = CARDS[0]
const coverImage = {
  url: coverCard.imagePath,
  width: 1024,
  height: 1536,
  alt: `${coverCard.nameZh} · ${coverCard.sceneTitle}`,
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: galleryTitle,
    template: `%s — ${galleryName}`,
  },
  description: galleryDescription,
  applicationName: galleryName,
  keywords: [galleryName, "二十四节气", "节气卡片", "四季", "卡片画廊"],
  openGraph: {
    title: galleryTitle,
    description: galleryDescription,
    type: "website",
    locale: "zh_CN",
    siteName: galleryName,
    images: [coverImage],
  },
  twitter: {
    card: "summary_large_image",
    title: galleryTitle,
    description: galleryDescription,
    images: [coverImage],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: "/favicon.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/icon-192.png",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="zh-CN"
      className={`${orbitron.variable} ${inter.variable} ${notoSerifSC.variable} ${maShanZheng.variable} ${cinzel.variable} scroll-smooth`}
      data-scroll-behavior="smooth"
    >
      <body className="min-h-dvh flex flex-col bg-deep-space text-text-primary font-body antialiased selection:bg-neon-cyan/20 selection:text-neon-cyan">
        {children}
      </body>
    </html>
  )
}
