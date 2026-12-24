"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./ui";

export interface FilterDef {
  key: string;
  label: string;
  options: { value: string; label: string }[];
}

export function FilterBar({ filters, q = "", searchLabel = "Search domains, anchors, notes" }: { filters: FilterDef[]; q?: string; searchLabel?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [term, setTerm] = useState(q);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => apply({ q: term }), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  function apply(patch: Record<string, string>) {
    const sp = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === "all") sp.delete(k);
      else sp.set(k, v);
    }
    if (patch.q === undefined && !term) sp.delete("q");
    router.push(`${pathname}?${sp.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[220px] flex-1">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" />
        <input className="field !pl-9" placeholder={searchLabel} value={term} onChange={(e) => setTerm(e.target.value)} />
      </div>
      {filters.map((f) => (
        <select key={f.key} className="field !w-auto" defaultValue={new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get(f.key) ?? "all"} onChange={(e) => apply({ [f.key]: e.target.value })}>
          <option value="all">{f.label}: all</option>
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}
