import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/toast";
import { PwaProvider } from "@/components/providers/pwa";
import { BrandRuntime } from "@/components/brand/brand-runtime";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  title: { default: "Vardren · Your workforce. Your operations. One platform.", template: "%s · Vardren" },
  manifest: "/manifest.webmanifest",
  applicationName: "Vardren",
  appleWebApp: { capable: true, title: "Vardren", statusBarStyle: "black-translucent" },
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  description: "Vardren Technologies. Your workforce. Your operations. One platform. Security workforce and operations management for security providers and in-house security teams across the UK.",
  openGraph: { siteName: "Vardren", type: "website", locale: "en_GB", title: "Vardren · Your workforce. Your operations. One platform.", description: "Rostering, HR, time and attendance, compliance, security operations, command and control and client reporting in one platform." },
};

export const viewport: Viewport = {
  themeColor: "#F5F4F9",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const themeScript = `try{localStorage.removeItem('vardren-theme');document.documentElement.dataset.theme='light'}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" data-theme="light" suppressHydrationWarning className="h-full">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <ThemeProvider>
          <PwaProvider>
            <BrandRuntime />
            {children}
            <Toaster />
          </PwaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
