import type { Metadata } from "next";
import { OfficerChat } from "@/components/officer/chat";

export const metadata: Metadata = { title: "Chat" };
export default function Page() { return <OfficerChat />; }
