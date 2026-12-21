import type { Meta } from "@storybook/nextjs-vite";

const meta: Meta = { title: "Foundations/Colour tokens", parameters: { layout: "padded" } };
export default meta;

const groups: Record<string, string[]> = {
  Surfaces: ["background", "surface", "surface-raised", "surface-sunken", "surface-hover"],
  Text: ["text-primary", "text-secondary", "text-muted", "text-link"],
  "Brand and action": ["primary", "primary-subtle", "brand-accent", "border-focus"],
  Status: ["success", "success-subtle", "warning", "warning-subtle", "critical", "critical-subtle", "info", "info-subtle"],
  Navigation: ["nav", "nav-hover", "nav-active"],
  Charts: ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"],
};

export const Tokens = () => (
  <div className="grid gap-6">
    {Object.entries(groups).map(([name, tokens]) => (
      <section key={name}>
        <h2 className="mb-2 text-sm font-semibold">{name}</h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
          {tokens.map((token) => (
            <div key={token} className="overflow-hidden rounded-md border border-border">
              <div className="h-12" style={{ background: `var(--${token})` }} />
              <p className="px-2 py-1 font-mono text-2xs text-fg-secondary">--{token}</p>
            </div>
          ))}
        </div>
      </section>
    ))}
    <section>
      <h2 className="mb-2 text-sm font-semibold">Brand gradient (sampled from the approved icon)</h2>
      <div className="h-3 rounded-full" style={{ background: "var(--brand-gradient)" }} role="img" aria-label="Brand yellow" />
    </section>
  </div>
);
