/**
 * Vardren design tokens for use in TypeScript (charts, canvas, docs).
 * CSS custom properties in src/styles/tokens.css are the source of truth
 * for styling; keep these values in step with that file.
 */
import { brand } from "@/config/brand";

/** The Vardren brand palette. Values come from the single brand configuration (src/config/brand.ts), which mirrors tokens.css. */
export const brandPalette = {
  yellow: { hex: brand.colours.yellow, use: "Primary brand colour and backgrounds; always with black text" },
  black: { hex: brand.colours.black, use: "Buttons, headings and icons" },
  white: { hex: brand.colours.white, use: "Main surfaces and navigation" },
  grey: { hex: brand.colours.grey, use: "Inactive elements and borders; never text" },
  lavender: { hex: brand.colours.pastel.lavender, use: "Feature cards; workforce management" },
  peach: { hex: brand.colours.pastel.peach, use: "Feature cards; incident management" },
  mint: { hex: brand.colours.pastel.mint, use: "Feature cards; human resources" },
  ice: { hex: brand.colours.pastel.ice, use: "Feature cards; scheduling and rostering" },
  lilac: { hex: brand.colours.pastel.lilac, use: "Secondary surfaces; Theo" },
  success: { hex: brand.colours.status.success, use: "Completed and positive states" },
  warning: { hex: brand.colours.status.warning, use: "Attention required" },
  critical: { hex: brand.colours.status.critical, use: "Emergencies and critical alerts only" },
} as const;

export const semanticTokens = [
  { token: "--background", light: "#F4F4F4", dark: "#000000", use: "App canvas" },
  { token: "--surface", light: "#FFFFFF", dark: "#111111", use: "Cards, panels, sheets" },
  { token: "--text-primary", light: "#000000", dark: "#FFFFFF", use: "Body and headings" },
  { token: "--text-muted", light: "#5F5F5F", dark: "#A8A8A8", use: "Meta, captions" },
  { token: "--border", light: "#E4E4E4", dark: "rgb(255 255 255 / .12)", use: "Dividers, outlines" },
  { token: "--action", light: "#000000", dark: "#FAF101", use: "Buttons and the current navigation item" },
  { token: "--action-subtle", light: "#FAF101", dark: "#2B2900", use: "Highlights" },
  { token: "--success", light: "#15803D", dark: "#22A55A", use: "Synced, complete, verified" },
  { token: "--warning", light: "#B45309", dark: "#D97706", use: "Attention, urgent, pending" },
  { token: "--critical", light: "#D92D20", dark: "#DC2626", use: "Emergency, critical, destructive" },
] as const;

export const radii = { sm: 6, md: 8, lg: 10, xl: 12 } as const;
export const spacingBase = 4;
export const touchTarget = { min: 44, comfortable: 48 } as const;

/** Chart series colours, read from CSS variables at runtime. */
export const chartSeries = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"] as const;
