/**
 * Working out whether a sign-in comes from a device this person has used before.
 * It looks at the browser family and operating system in the user agent, not the IP address, so moving between networks does not raise an alert.
 * Pure functions with no side effects, so they can be tested.
 */
const browsers: [RegExp, string][] = [[/Edg(?:e|A|iOS)?\//, "Edge"], [/OPR\/|Opera/, "Opera"], [/(?:Chrome|CriOS)\//, "Chrome"], [/(?:Firefox|FxiOS)\//, "Firefox"], [/Safari\//, "Safari"]];
const systems: [RegExp, string][] = [[/Windows/, "Windows"], [/iPhone|iPad|iPod/, "iOS"], [/Android/, "Android"], [/Mac OS X|Macintosh/, "macOS"], [/CrOS/, "ChromeOS"], [/Linux/, "Linux"]];

export function deviceOf(userAgent: string | null | undefined): { browser: string; system: string } {
  const ua = userAgent ?? "";
  return { browser: browsers.find(([test]) => test.test(ua))?.[1] ?? "Unknown browser", system: systems.find(([test]) => test.test(ua))?.[1] ?? "unknown system" };
}

/** "Chrome on Windows". */
export const describeDevice = (userAgent: string | null | undefined) => { const { browser, system } = deviceOf(userAgent); return `${browser} on ${system}`; };

/** True when the person has earlier sessions but none from this browser and system. A first ever sign-in is not "new", because there is nothing to compare with. */
export function isNewDevice(previousUserAgents: readonly (string | null | undefined)[], currentUserAgent: string | null | undefined): boolean {
  if (!previousUserAgents.length) return false;
  const now = describeDevice(currentUserAgent);
  return !previousUserAgents.some((agent) => describeDevice(agent) === now);
}
