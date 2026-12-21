import type { Metadata } from "next";
import { OfficerHome } from "@/components/officer/home";

export const metadata: Metadata = { title: "Home" };
export default function Page() { return <OfficerHome />; }
