import type { NextConfig } from "next";

/** VARDREN_STATIC_EXPORT=1 builds a static, relative-path preview (out/) for sharing. */
const isExport = process.env.VARDREN_STATIC_EXPORT === "1";

const turbopack: NextConfig["turbopack"] = {
  rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
};

/**
 * Sent on every response. frame-ancestors stops other sites framing Vardren (clickjacking); the rest are standard hardening.
 * Scripts are not restricted by the CSP yet: Next.js injects inline scripts, so a script policy needs per-request nonces (planned).
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()" },
];

const nextConfig: NextConfig = isExport
  ? { output: "export", images: { unoptimized: true }, assetPrefix: ".", trailingSlash: true, turbopack }
  : {
      cacheComponents: true,
      partialPrefetching: true,
      turbopack,
      // The signed-in application keeps its internal route; /app is the public address.
      async headers() {
        return [
          { source: "/:path*", headers: securityHeaders },
          { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
          { source: "/manifest.webmanifest", headers: [{ key: "Content-Type", value: "application/manifest+json" }] },
        ];
      },
      async rewrites() { return [{ source: "/app", destination: "/prototype" }]; },
    };

export default nextConfig;
