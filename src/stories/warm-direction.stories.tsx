import * as React from "react";
import type { Meta } from "@storybook/nextjs-vite";
import { Check, Clock, Home, Briefcase, MessageSquare, AlertTriangle } from "lucide-react";
import { StatTile } from "@/components/ui/stat-tile";
import { ShiftHero } from "@/components/ui/shift-hero";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";
import { PillTabs } from "@/components/ui/pill-tabs";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Figures } from "@/components/ui/figures";
import { tints, tintClass } from "@/lib/tint";

const meta: Meta = { title: "Foundations/Warm direction", parameters: { layout: "padded" } };
export default meta;

export const Tints = () => (
  <ul className="flex flex-wrap gap-2">
    {tints.map((tint) => <li key={tint} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${tintClass[tint]}`}><Avatar name={tint} size={24} tint={tint} />{tint}</li>)}
  </ul>
);

export const StatTiles = () => (
  <div className="grid max-w-3xl grid-cols-2 gap-3">
    <StatTile label="Scheduled hours" value="744h" icon={<Clock />} tint="lavender" />
    <StatTile label="Unfilled" value={10} note="Open the list to cover them" icon={<AlertTriangle />} tint="peach" tone="critical" />
    <StatTile label="Accepted" value={21} icon={<Check />} tint="mint" />
  </div>
);

export const ActionButtons = () => (
  <div className="flex flex-wrap gap-2"><Button>New shift</Button><Button variant="dark">Selected</Button><Button variant="secondary">Secondary</Button></div>
);

export const TodaysShift = () => (
  <div className="max-w-sm">
    <ShiftHero time="07:00–19:00" detail="Main gate · check calls every 60 min" status="Not clocked in">
      <SlideToConfirm label="Slide to clock in" onConfirm={() => undefined} />
    </ShiftHero>
  </div>
);

export const PhoneTabs = () => (
  <PillTabs className="max-w-sm" tabs={[{ id: "today", label: "Today", icon: Home, current: true, onSelect: () => undefined }, { id: "work", label: "Work", icon: Briefcase, onSelect: () => undefined }, { id: "chat", label: "Messages", icon: MessageSquare, onSelect: () => undefined }]} />
);

export const OverviewFigures = () => (
  <Figures items={[
    { key: "a", label: "Open escalations", value: 0, tone: "warning", quiet: true },
    { key: "b", label: "Major incidents", value: 2, tone: "critical", onSelect: () => undefined },
    { key: "c", label: "Patrols in progress", value: 3 },
    { key: "d", label: "Compliant", value: "96%", tone: "success" },
  ]} />
);
