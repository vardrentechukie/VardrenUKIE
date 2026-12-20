import * as React from "react";
import type { Meta } from "@storybook/nextjs-vite";
import { Check, Clock, Home, Briefcase, MessageSquare, AlertTriangle } from "lucide-react";
import { StatTile } from "@/components/ui/stat-tile";
import { ShiftHero } from "@/components/ui/shift-hero";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";
import { PillTabs } from "@/components/ui/pill-tabs";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { NotificationsList, type NotificationItem } from "@/components/company/notifications-view";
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

const sample = (hoursAgo: number): string => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
const sampleItems: NotificationItem[] = [
  { id: "1", at: sample(1), title: "Shift change published", body: "Your shift on Friday now starts at 19:00.", tone: "info", read: false },
  { id: "2", at: sample(3), title: "Licence expires in 14 days", body: "Renew before the expiry date to stay rostered.", tone: "warning", read: false },
  { id: "3", at: sample(30), title: "Incident escalated", body: "An incident was raised to critical.", tone: "critical", read: true },
  { id: "4", at: sample(60), title: "Timesheet approved", body: "Your timesheet for last week was approved.", tone: "success", read: true },
];
export const NotificationsPage = () => {
  const [items, setItems] = React.useState(sampleItems);
  return <NotificationsList items={items} onMark={(id, read) => setItems((all) => all.map((item) => (item.id === id ? { ...item, read } : item)))} onMarkAll={() => setItems((all) => all.map((item) => ({ ...item, read: true })))} />;
};
