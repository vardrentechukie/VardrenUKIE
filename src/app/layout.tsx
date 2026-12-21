import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "@fontsource-variable/geist-mono";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { themeBootScript } from "@/lib/theme";
import { Toaster } from "@/components/ui/toast";
import { PwaProvider } from "@/components/providers/pwa";
import { brand, brandTitle } from "@/config/brand";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  title: { default: brandTitle, template: `%s · ${brand.name}` },
  manifest: "/manifest.webmanifest",
  applicationName: "Vardren",
  appleWebApp: { capable: true, title: "Vardren", statusBarStyle: "black-translucent" },
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  description: "Vardren Technologies. The complete workforce and operations platform for security companies. Built from frontline experience.",
  openGraph: { siteName: "Vardren", type: "website", locale: "en_GB", title: "Vardren · Built from frontline experience.", description: "One connected platform for security workforces, frontline operations, communications, HR and compliance." },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: brand.chrome.themeColour }, { media: "(prefers-color-scheme: dark)", color: brand.chrome.themeColourDark }],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};


export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" data-theme="light" suppressHydrationWarning className="h-full">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-full">
        <ThemeProvider>
          <PwaProvider>
            {children}
            <Toaster />
          </PwaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
