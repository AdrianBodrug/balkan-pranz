import { ICON_VERSION } from "@/lib/icon-version";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { I18nProvider } from "@/lib/i18n/client";
import { getLang } from "@/lib/i18n/server";
import { getTheme, THEME_COLOR } from "@/lib/theme";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-inter" });

/**
 * Manifest and icons follow the user's theme, so "Add to Home Screen" picks the matching icon.
 * (Phones read these once, when the shortcut is created.)
 */
export async function generateMetadata(): Promise<Metadata> {
  const theme = await getTheme();
  return {
    title: { default: "Prânz Balkan", template: "%s · Prânz Balkan" },
    description: "Alegerea prânzului pentru angajații Balkan Pharmaceuticals",
    applicationName: "Prânz Balkan",
    manifest: `/manifest-${theme}.webmanifest?v=${ICON_VERSION}`,
    icons: {
      icon: [{ url: `/icons/${theme}-favicon.png?v=${ICON_VERSION}`, sizes: "64x64", type: "image/png" }],
      apple: [{ url: `/icons/${theme}-apple-touch.png?v=${ICON_VERSION}`, sizes: "180x180", type: "image/png" }],
    },
    appleWebApp: { capable: true, title: "Prânz Balkan", statusBarStyle: theme === "dark" ? "black" : "default" },
    formatDetection: { telephone: false },
    robots: { index: false, follow: false },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await getTheme();
  return {
    themeColor: THEME_COLOR[theme],
    colorScheme: theme,
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [lang, theme] = await Promise.all([getLang(), getTheme()]);
  return (
    <html lang={lang} className={`${inter.variable} ${theme === "dark" ? "dark" : ""}`}>
      <body className="min-h-dvh antialiased">
        <I18nProvider lang={lang}>{children}</I18nProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
