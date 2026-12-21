import type { MetadataRoute } from "next";

/** The officer application installs on its own, scoped to /officer so it never captures the desktop workspace. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/officer", name: "Vardren Officer", short_name: "Vardren", description: "Shifts, records and messages for officers on duty.",
    start_url: "/officer/home", scope: "/officer/", display: "standalone", orientation: "portrait", background_color: "#FFFFFF", theme_color: "#000000", lang: "en-GB",
    categories: ["business", "productivity"],
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }],
  };
}
