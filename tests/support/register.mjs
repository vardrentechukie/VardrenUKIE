// Lets node:test import the server's TypeScript modules directly: resolves the "@/..." alias, extension-less relative
// imports, and replaces modules that need a live server (database client, Better Auth, "server-only") with test doubles.
import { register } from "node:module";
register(new URL("./hooks.mjs", import.meta.url));
