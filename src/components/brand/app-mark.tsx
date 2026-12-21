import * as React from "react";
import { cn } from "@/lib/utils";
import { brand } from "@/config/brand";

/** The Vardren application icon. The same for every organisation. */
export function AppMark({ size, className }: { size: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={brand.assets.icon512} alt={brand.name} width={size} height={size} className={cn("rounded-[22%] shadow-[0_8px_24px_-8px_rgb(0_0_0/0.35)]", className)} style={{ width: size, height: size }} />;
}
