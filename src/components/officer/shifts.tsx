"use client";
import { MyCalendar } from "@/prototype/suite/calendar";
import { ClaimShifts } from "@/prototype/suite/claim-shifts";

/** My calendar (with accept and decline) and the open shifts at my sites that I can ask for. */
export function OfficerShifts() {
  return <div className="grid gap-6 p-4"><MyCalendar /><ClaimShifts /></div>;
}
