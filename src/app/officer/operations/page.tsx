import type { Metadata } from "next";
import { OfficerOperations } from "@/components/officer/operations";

export const metadata: Metadata = { title: "Operations" };
export default function Page() { return <OfficerOperations />; }
