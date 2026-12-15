import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const src = fileURLToPath(new URL("../../src/", import.meta.url));
const doubles = {
  "server-only": new URL("./doubles/empty.mjs", import.meta.url).href,
  [join(src, "server/database.ts")]: new URL("./doubles/database.mjs", import.meta.url).href,
  [join(src, "lib/local-auth/server.ts")]: new URL("./doubles/local-auth.mjs", import.meta.url).href,
};
const withExtension = (base) => [base, base + ".ts", base + ".tsx", join(base, "index.ts")].find((path) => existsSync(path) && !path.endsWith("/"));

export async function resolve(specifier, context, next) {
  if (doubles[specifier]) return { url: doubles[specifier], shortCircuit: true };
  let path;
  if (specifier.startsWith("@/")) path = withExtension(join(src, specifier.slice(2)));
  else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:") && fileURLToPath(context.parentURL).startsWith(src)) path = withExtension(fileURLToPath(new URL(specifier, context.parentURL)));
  if (path) {
    if (doubles[path]) return { url: doubles[path], shortCircuit: true };
    return { url: pathToFileURL(path).href, shortCircuit: true };
  }
  return next(specifier, context);
}
