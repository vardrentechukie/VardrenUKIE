import type { Metadata } from "next";
import { OfficerProfile } from "@/components/officer/profile";

export const metadata: Metadata = { title: "Profile" };
export default function Page() { return <OfficerProfile />; }
