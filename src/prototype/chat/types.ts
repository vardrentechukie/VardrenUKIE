import type { Presented } from "@/domain/chat";

export type ChatChannel = {
  id: string; kind: "direct" | "group" | "site" | "regional" | "announcement" | "incident" | "client"; name: string; access: string; siteId: string | null; incidentRef: string | null;
  restricted: boolean; canPost: boolean; lastSeq: number; readSeq: number; unread: number; legalHold: boolean; notify?: "all" | "mentions" | "urgent" | "none";
  lastAt: string | null; pinned: boolean; archived: boolean; mutedUntil: string | null;
};
export type ChatDetails = {
  channelId: string; memberTotal: number; members: { id: string; name: string }[]; audience: string;
  files: { messageId: string; at: string; from: string; file: unknown }[]; pinned: ChatMessage[]; incidentRef: string | null; legalHold: boolean;
};
export type ChatMessage = Presented;
export type Person = { id: string; name: string; role: string; siteIds: string[] };
export type Pending = {
  clientMsgId: string; channelId: string; body: string; kind: "message" | "broadcast" | "status" | "alert"; priority: "normal" | "urgent" | "critical";
  replyTo?: string; mentions: string[]; visibility: "internal" | "shared"; at: string; state: "sending" | "failed"; error?: string; serverId?: string; attempts?: number;
};
export type FileInfo = { name: string; type: string; size: number };
export const fileOf = (value: unknown): FileInfo | null => {
  const file = value as Partial<FileInfo> | null;
  return file && typeof file.name === "string" && typeof file.type === "string" ? { name: file.name, type: file.type, size: Number(file.size ?? 0) } : null;
};
