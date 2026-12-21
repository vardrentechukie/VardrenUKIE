"use client";
import * as React from "react";
import { Download, FileText, Image as ImageIcon } from "lucide-react";
import { chatCall } from "@/services/api";
import { toast } from "@/components/ui/toast";
import { fileOf } from "./types";
import { size } from "./format";

const cache = new Map<string, { url: string; at: number }>();
const signed = async (messageId: string, purpose: "download" | "preview" | "thumbnail") => {
  const key = messageId + purpose, hit = cache.get(key);
  if (hit && purpose !== "download" && Date.now() - hit.at < 200_000) return hit.url;
  const { url } = await chatCall<{ url: string }>("chat.fileUrl", { messageId, purpose });
  cache.set(key, { url, at: Date.now() });
  return url;
};

export function Attachment({ messageId, file }: { messageId: string; file: unknown }) {
  const info = fileOf(file);
  const [thumb, setThumb] = React.useState<string | null>(null);
  const image = info?.type.startsWith("image/");
  React.useEffect(() => {
    if (!image) return;
    let live = true;
    signed(messageId, "thumbnail").then((url) => { if (live) setThumb(url); }).catch(() => undefined);
    return () => { live = false; };
  }, [messageId, image]);
  if (!info) return null;
  const open = async (purpose: "download" | "preview") => {
    try {
      const url = await signed(messageId, purpose);
      if (purpose === "preview") { window.open(url, "_blank", "noopener,noreferrer"); return; }
      const link = document.createElement("a"); link.href = url; link.download = info.name; link.rel = "noreferrer"; document.body.appendChild(link); link.click(); link.remove();
    } catch (cause) { toast({ tone: "critical", title: "Attachment unavailable", description: cause instanceof Error ? cause.message : "Try again." }); }
  };
  return (
    <div className="mt-1 flex max-w-xs flex-col gap-2 rounded-[22px] bg-surface-raised shadow-xs p-2 text-fg">
      {image && thumb && (
        <button onClick={() => void open("preview")} aria-label={`Open ${info.name}`} className="overflow-hidden rounded-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumb} alt={info.name} className="max-h-48 w-full object-cover" />
        </button>
      )}
      <div className="flex items-center gap-2">
        {image ? <ImageIcon size={18} aria-hidden /> : <FileText size={18} aria-hidden />}
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{info.name}</span><span className="block text-xs text-fg-muted">{size(info.size)}</span></span>
        <button onClick={() => void open("download")} aria-label={`Download ${info.name}`} className="grid size-10 place-items-center rounded-md text-fg-secondary hover:bg-surface-hover"><Download size={18} /></button>
      </div>
    </div>
  );
}
