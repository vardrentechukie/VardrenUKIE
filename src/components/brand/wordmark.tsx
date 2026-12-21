"use client";
import { brand } from "@/config/brand";
import Image from "next/image";
import { cn } from "@/lib/utils";

/** Width over height of the supplied Vardren artwork. */
const RATIO = 1016 / 218;

/**
 * Official Vardren wordmark. Supplied artwork, never redrawn.
 * `tone="reverse"` uses the white variant for navy/dark surfaces
 * (white lettering; the gradient V and full stop are unchanged).
 */
export function Wordmark({
  height = 24,
  tone = "default",
  className,
  priority,
}: {
  height?: number;
  tone?: "default" | "reverse" | "auto";
  className?: string;
  priority?: boolean;
}) {
  const width = Math.round(height * RATIO);
  if (tone === "auto") {
    return (
      <span className={cn("inline-flex", className)} style={{ height }}>
        <Image src={brand.assets.wordmark} alt={brand.name} width={width} height={height} priority={priority} className="dark:hidden" />
        <Image src={brand.assets.wordmarkReverse} alt={brand.name} width={width} height={height} priority={priority} className="hidden dark:block" />
      </span>
    );
  }
  return <Image src={tone === "reverse" ? brand.assets.wordmarkReverse : brand.assets.wordmark} alt={brand.name} width={width} height={height} priority={priority} className={className} />;
}
