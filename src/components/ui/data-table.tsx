"use client";
import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Table, THead, TBody, TR, TH, TD } from "./table";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { cn } from "@/lib/utils";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  className?: string;
};

/** Sortable, selectable, paginated table for desktop record lists. */
export function DataTable<T extends { id: string }>({
  columns,
  rows,
  pageSize = 8,
  selectable,
  onRowClick,
  activeId,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  pageSize?: number;
  selectable?: boolean;
  onRowClick?: (row: T) => void;
  activeId?: string;
  empty?: React.ReactNode;
}) {
  const [sort, setSort] = React.useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const [page, setPage] = React.useState(0);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());

  const sorted = React.useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a), vb = col.sortValue!(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * (sort.dir === "asc" ? 1 : -1);
    });
  }, [rows, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const view = sorted.slice(page * pageSize, page * pageSize + pageSize);
  const allOnPage = view.length > 0 && view.every((r) => selected.has(r.id));

  if (rows.length === 0 && empty) return <>{empty}</>;

  return (
    <div className="overflow-hidden rounded-[22px] bg-surface-raised ring-1 ring-border">
      {selectable && selected.size > 0 && (
        <div className="flex items-center justify-between border-b border-border bg-primary-subtle px-3 py-2 text-sm text-primary-subtle-foreground">
          <span>{selected.size} selected</span>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
        </div>
      )}
      <Table>
        <THead>
          <tr>
            {selectable && (
              <TH className="w-10">
                <Checkbox
                  aria-label="Select all on page"
                  checked={allOnPage}
                  onCheckedChange={(v) => {
                    const next = new Set(selected);
                    view.forEach((r) => (v ? next.add(r.id) : next.delete(r.id)));
                    setSelected(next);
                  }}
                />
              </TH>
            )}
            {columns.map((c) => (
              <TH key={c.key} className={c.className} aria-sort={sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                {c.sortValue ? (
                  <button
                    className="inline-flex items-center gap-1 hover:text-fg"
                    onClick={() => setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === "asc" ? "desc" : "asc" } : { key: c.key, dir: "asc" }))}
                  >
                    {c.header}
                    {sort?.key === c.key ? (sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-50" />}
                  </button>
                ) : c.header}
              </TH>
            ))}
          </tr>
        </THead>
        <TBody>
          {view.map((row) => (
            <TR
              key={row.id}
              data-selected={selected.has(row.id) || activeId === row.id}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(onRowClick && "cursor-pointer hover:bg-surface-hover")}
            >
              {selectable && (
                <TD onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    aria-label="Select row"
                    checked={selected.has(row.id)}
                    onCheckedChange={(v) => {
                      const next = new Set(selected);
                      if (v) next.add(row.id); else next.delete(row.id);
                      setSelected(next);
                    }}
                  />
                </TD>
              )}
              {columns.map((c) => <TD key={c.key} className={c.className}>{c.cell(row)}</TD>)}
            </TR>
          ))}
        </TBody>
      </Table>
      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs text-fg-muted">
        <span className="tabular">
          {sorted.length === 0 ? "0" : `${page * pageSize + 1}–${Math.min(sorted.length, (page + 1) * pageSize)}`} of {sorted.length}
        </span>
        <div className="flex gap-1">
          <Button size="icon-sm" variant="ghost" aria-label="Previous page" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="Next page" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}><ChevronRight /></Button>
        </div>
      </div>
    </div>
  );
}
