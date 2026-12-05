import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { SiteThemeProvider } from "@/components/layout/SiteThemeProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Şantiye Yönetim Sistemi",
  description: "Çok projeli standart imalat, ilerleme, maliyet ve taşeron takip sistemi",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Şantiye",
  },
};

export const viewport: Viewport = {
  themeColor: "#18181b",
};

const THEME_BOOT_SCRIPT = `
(function() {
  try {
    var mode = localStorage.getItem('theme');
    if (!mode) {
      var raw = localStorage.getItem('proje_sukr_site_config');
      if (raw) {
        var cfg = JSON.parse(raw);
        if (cfg && cfg.theme && cfg.theme.defaultMode) mode = cfg.theme.defaultMode;
      }
    }
    var isDark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', Boolean(isDark));
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen bg-[#fafafa] text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 font-sans flex flex-col">
        <Script id="theme-boot" strategy="beforeInteractive">
          {THEME_BOOT_SCRIPT}
        </Script>
        <PwaRegistrar />
        <SiteThemeProvider />
        {children}
      </body>
    </html>
  );
}
