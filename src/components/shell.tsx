"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./ui";
import { SignOut } from "./sign-out";

const NAV = [
  { href: "/app/link-farm", label: "Link farm checker", icon: "radar", hint: "Publisher due diligence" },
  { href: "/app/profile", label: "Backlink intelligence", icon: "link", hint: "Analyze a domain" },
  { href: "/app/checker", label: "Run a live check", icon: "radar", hint: "Paste a URL and scan" },
  { href: "/app", label: "Overview", icon: "chart", hint: "Workspace risk posture" },
  { href: "/app/parasite", label: "Saved publishers", icon: "shield", hint: "Publisher risk audit" },
  { href: "/app/backlinks", label: "Saved backlinks", icon: "link", hint: "Link & spam scoring" },
  { href: "/app/networks", label: "Network Clusters", icon: "network", hint: "Footprint clustering" },
  { href: "/app/integrations", label: "Ahrefs integration", icon: "plug", hint: "Tool connection + sync" },
  { href: "/app/reports", label: "Reports & Export", icon: "download", hint: "CSV / JSON / disavow" },
  { href: "/app/settings", label: "Settings", icon: "cog", hint: "Account & data controls" },
];

export function Shell({
  user,
  counts,
  children,
}: {
  user: { name: string; email: string; role: string };
  counts: { parasite: number; backlinks: number; toxic: number };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="min-h-screen lg:flex">
      {/* ---------------------------------------------------------- sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[268px] shrink-0 border-r border-[color:var(--color-line)] bg-[rgba(7,11,17,0.97)] backdrop-blur transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-full flex-col gap-4 p-4">
          <Link href="/app" className="flex items-center gap-2.5 rounded-lg px-1 py-2">
            <span className="grid h-9 w-9 place-items-center rounded-lg border border-[rgba(79,227,176,0.4)] bg-[rgba(79,227,176,0.1)] text-mint">
              <Icon name="radar" className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-[family-name:var(--font-display)] text-[0.95rem] font-bold leading-tight tracking-tight text-fog">
                Strat<span className="text-mint">SEO</span>
              </span>
              <span className="label">STRATEGY WORKSPACE</span>
            </span>
          </Link>

          <nav className="flex flex-col gap-1">
            {NAV.map((item) => {
              const active = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
              return (
                <Link key={item.href} href={item.href} data-active={active} className="nav-link">
                  <Icon name={item.icon} className={`h-4 w-4 ${active ? "text-mint" : "text-dim"}`} />
                  <span className="flex-1">{item.label}</span>
                  {item.href === "/app/parasite" && counts.parasite > 0 && <span className="mono text-[0.68rem] text-dim">{counts.parasite}</span>}
                  {item.href === "/app/backlinks" && counts.backlinks > 0 && <span className="mono text-[0.68rem] text-dim">{counts.backlinks}</span>}
                  {item.href === "/app/networks" && counts.toxic > 0 && <span className="chip tone-toxic !px-1.5 !py-0">{counts.toxic}</span>}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto space-y-3">
            <div className="panel-flat px-3 py-3">
              <div className="label">Strategist workspace</div>
              <div className="mt-1.5 truncate text-[0.82rem] font-medium text-fog">{user.name}</div>
              <div className="truncate text-[0.72rem] text-dim">{user.email}</div>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="chip tone-mint">Workspace active</span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}

      {/* ------------------------------------------------------------- main */}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-[color:var(--color-line)] bg-[rgba(7,11,17,0.85)] px-4 py-3 backdrop-blur">
          <button className="btn btn-ghost !px-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
            <Icon name="layers" className="h-4 w-4" />
          </button>
          <div className="mono truncate text-[0.74rem] text-dim">
            <span className="text-mint">~/</span>
            {pathname.replace("/app", "").replace(/^\//, "").replace(/\//g, " / ") || "overview"}
          </div>
          <div className="ml-auto hidden items-center gap-2 sm:flex">
            <span className="chip tone-mint">
              <span className="live-dot bg-current" /> strategy workspace
            </span>
            <Link href="/app/checker" className="btn btn-primary !py-2 text-[0.78rem]">
              <Icon name="plus" className="h-4 w-4" /> New check
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6">{children}</main>
      </div>
    </div>
  );
}
