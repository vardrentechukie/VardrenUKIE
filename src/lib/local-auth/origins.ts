/**
 * The browser origins allowed to call sign-in and signup. BETTER_AUTH_URL is always trusted, together with its
 * www or bare-domain twin (so https://vardren.co.uk and https://www.vardren.co.uk both work). Extra addresses,
 * such as the Railway domain while a custom domain is set up, go in BETTER_AUTH_TRUSTED_ORIGINS, separated by commas.
 */
export function trustedOrigins(baseURL: string, extra = ""): string[] {
  const out = new Set<string>();
  const add = (value: string) => {
    try {
      const url = new URL(value.trim());
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      out.add(url.origin);
      if (url.hostname === "localhost" || /^[\d.]+$/.test(url.hostname) || url.hostname.endsWith(".up.railway.app")) return;
      const twin = url.hostname.startsWith("www.") ? url.hostname.slice(4) : "www." + url.hostname;
      if (twin.includes(".")) out.add(`${url.protocol}//${twin}${url.port ? ":" + url.port : ""}`);
    } catch { /* ignore anything that is not a full address */ }
  };
  add(baseURL);
  for (const item of extra.split(",")) if (item.trim()) add(item);
  return [...out];
}
