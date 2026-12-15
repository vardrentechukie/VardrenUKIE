import { randomUUID } from "node:crypto";

/**
 * An in-memory stand-in for the Supabase service-role client. It applies every filter the server code asks for and
 * nothing else, exactly like the real service role (which bypasses row level security). So if a server action forgets
 * its organisation filter, rows from the other company come back here too, and the isolation tests fail.
 * Unsupported query features throw, so a test can never pass by silently ignoring a filter.
 */
const read = (row, column) => {
  const json = column.match(/^([a-z_]+)->>(.+)$/);
  if (json) { const value = row[json[1]]?.[json[2]]; return value === undefined || value === null ? null : String(value); }
  if (!/^[a-z_]+$/.test(column)) throw new Error(`fake-db: unsupported column expression ${column}`);
  return row[column];
};
const compare = (a, b) => (a === b ? 0 : a === null || a === undefined ? -1 : b === null || b === undefined ? 1 : a < b ? -1 : 1);
const like = (value, pattern) => new RegExp("^" + String(pattern).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".") + "$", "i").test(String(value ?? ""));
const same = (a, b) => (typeof a === "object" && a !== null) || (typeof b === "object" && b !== null) ? JSON.stringify(a) === JSON.stringify(typeof b === "string" && typeof a === "object" ? JSON.parse(b) : b) : a === b || String(a) === String(b);

function orClause(text) {
  // Supports the forms the server uses: "col.eq.value,col.ilike.%x%".
  return text.split(",").map((part) => {
    const [column, op, ...rest] = part.split(".");
    const value = rest.join(".");
    if (op === "eq") return (row) => same(read(row, column), value);
    if (op === "ilike") return (row) => like(read(row, column), value);
    if (op === "is" && value === "null") return (row) => read(row, column) === null || read(row, column) === undefined;
    throw new Error(`fake-db: unsupported or() clause ${part}`);
  });
}

class Query {
  constructor(store, table) { this.store = store; this.table = table; this.filters = []; this.action = "select"; this.payload = undefined; this.mode = "many"; this.orders = []; this.max = undefined; this.countOnly = false; this.returning = false; this.conflict = undefined; this.ignoreDuplicates = false; }
  rows() { return (this.store.tables[this.table] ??= []); }
  select(_columns, options) { if (this.action === "select") { if (options?.head) this.countOnly = true; } else this.returning = true; return this; }
  insert(values) { this.action = "insert"; this.payload = values; return this; }
  update(values) { this.action = "update"; this.payload = values; return this; }
  upsert(values, options = {}) { this.action = "upsert"; this.payload = values; this.conflict = options.onConflict; this.ignoreDuplicates = !!options.ignoreDuplicates; return this; }
  delete() { this.action = "delete"; return this; }
  eq(c, v) { this.filters.push((r) => same(read(r, c), v)); return this; }
  neq(c, v) { this.filters.push((r) => !same(read(r, c), v)); return this; }
  gt(c, v) { this.filters.push((r) => compare(read(r, c), v) > 0); return this; }
  gte(c, v) { this.filters.push((r) => compare(read(r, c), v) >= 0); return this; }
  lt(c, v) { this.filters.push((r) => compare(read(r, c), v) < 0); return this; }
  lte(c, v) { this.filters.push((r) => compare(read(r, c), v) <= 0); return this; }
  in(c, list) { this.filters.push((r) => list.some((v) => same(read(r, c), v))); return this; }
  is(c, v) { if (v !== null) throw new Error("fake-db: is() only supports null"); this.filters.push((r) => read(r, c) === null || read(r, c) === undefined); return this; }
  not(c, op, v) { if (op !== "is" || v !== null) throw new Error(`fake-db: unsupported not(${op})`); this.filters.push((r) => read(r, c) !== null && read(r, c) !== undefined); return this; }
  ilike(c, v) { this.filters.push((r) => like(read(r, c), v)); return this; }
  contains(c, v) { this.filters.push((r) => Array.isArray(read(r, c)) ? v.every((item) => read(r, c).includes(item)) : Object.entries(v).every(([k, x]) => same(read(r, c)?.[k], x))); return this; }
  or(text) { const any = orClause(text); this.filters.push((r) => any.some((test) => test(r))); return this; }
  order(c, options = {}) { this.orders.push([c, options.ascending !== false]); return this; }
  limit(n) { this.max = n; return this; }
  range(from, to) { this.offset = from; this.max = to - from + 1; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  match(object) { for (const [k, v] of Object.entries(object)) this.eq(k, v); return this; }
  filter() { throw new Error("fake-db: filter() is not supported"); }
  then(resolve, reject) { try { resolve(this.run()); } catch (error) { reject(error); } }
  matching() { return this.rows().filter((row) => this.filters.every((test) => test(row))); }
  run() {
    this.store.log.push({ table: this.table, action: this.action });
    let data;
    if (this.action === "select") {
      data = this.matching().map((row) => structuredClone(row));
      for (const [c, asc] of [...this.orders].reverse()) data.sort((a, b) => compare(read(a, c), read(b, c)) * (asc ? 1 : -1));
      if (this.offset) data = data.slice(this.offset);
      if (this.max !== undefined) data = data.slice(0, this.max);
      if (this.countOnly) return { data: null, count: data.length, error: null };
    } else if (this.action === "insert" || this.action === "upsert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((row) => ({ id: randomUUID(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), version: 1, ...structuredClone(row) }));
      data = [];
      for (const row of list) {
        const keys = this.action === "upsert" ? (this.conflict ?? "id").split(",") : ["id"];
        const existing = this.rows().find((other) => keys.every((key) => same(other[key], row[key])));
        if (existing && this.action === "insert") return { data: null, error: { message: "duplicate key value", code: "23505" } };
        if (existing) { if (!this.ignoreDuplicates) Object.assign(existing, row); data.push(structuredClone(existing)); continue; }
        this.rows().push(row); data.push(structuredClone(row));
      }
    } else if (this.action === "update") {
      const hit = this.matching();
      for (const row of hit) Object.assign(row, structuredClone(this.payload));
      data = hit.map((row) => structuredClone(row));
    } else if (this.action === "delete") {
      const hit = new Set(this.matching());
      this.store.tables[this.table] = this.rows().filter((row) => !hit.has(row));
      data = [...hit];
    }
    if (this.mode === "single") return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { message: "Expected one row", code: "PGRST116" } };
    if (this.mode === "maybe") return data.length > 1 ? { data: null, error: { message: "More than one row" } } : { data: data[0] ?? null, error: null };
    return { data: this.action === "select" || this.returning ? data : null, error: null, count: data.length };
  }
}

export function fakeDb(tables = {}) {
  const store = { tables: structuredClone(tables), log: [], counters: new Map() };
  const storage = { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://storage.invalid/x" }, error: null }), upload: async () => ({ data: {}, error: null }), remove: async () => ({ data: [], error: null }) }) };
  return {
    store,
    storage,
    from: (table) => new Query(store, table),
    rpc: async (name, args) => {
      if (name === "suite_next_reference") { const key = `${args.p_organization_id}:${args.p_collection}`; const n = (store.counters.get(key) ?? 0) + 1; store.counters.set(key, n); return { data: `${args.p_prefix ?? "REF"}-${String(n).padStart(6, "0")}`, error: null }; }
      throw new Error(`fake-db: rpc ${name} is not supported`);
    },
  };
}
