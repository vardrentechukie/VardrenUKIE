"use client";
import * as React from "react";
import { ChatApp } from "./chat-app";

/** Company messaging. */
export function Messaging({ compact = false, mobile = false, className, initialId, initialIncident, onExit }: { compact?: boolean; mobile?: boolean; className?: string; initialId?: string; initialIncident?: string; onExit?: () => void }) {
  void initialId;
  return <ChatApp compact={compact} mobile={mobile} className={className} initialIncident={initialIncident} onExit={onExit} />;
}

const incidentKey = "vardren.chat.incident";
/** Lets another screen ask messaging to open an incident's conversation, without a shared store. */
export const requestIncidentChat = (ref: string) => { try { sessionStorage.setItem(incidentKey, ref); } catch { /* the list opens instead */ } };
export const takeIncidentChat = () => { try { const ref = sessionStorage.getItem(incidentKey) ?? undefined; sessionStorage.removeItem(incidentKey); return ref; } catch { return undefined; } };
