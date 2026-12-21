import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "@fontsource-variable/geist-mono";
import "../src/app/globals.css";
import * as React from "react";
import type { Preview } from "@storybook/nextjs-vite";

/**
 * Every story renders in the real tokens. The toolbar switches the appearance (light, dark, control room) so each component
 * can be checked in all three. Nothing here is mocked data for the product: stories use obviously invented examples.
 */
const preview: Preview = {
  globalTypes: {
    theme: { description: "Appearance", toolbar: { title: "Appearance", icon: "mirror", items: [{ value: "light", title: "Light" }, { value: "dark", title: "Dark" }, { value: "control", title: "Control room" }], dynamicTitle: true } },
  },
  initialGlobals: { theme: "light" },
  decorators: [
    (Story, context) => {
      const theme = (context.globals.theme as string) ?? "light";
      React.useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.style.colorScheme = theme === "light" ? "light" : "dark"; }, [theme]);
      return <div data-theme={theme} className="min-h-24 bg-background p-6 text-fg"><Story /></div>;
    },
  ],
  parameters: { layout: "fullscreen", a11y: { test: "error" }, controls: { expanded: true } },
};
export default preview;
