import type { Metadata } from "next";
import { OfficerShifts } from "@/components/officer/shifts";

export const metadata: Metadata = { title: "Shifts" };
export default function Page() { return <OfficerShifts />; }
