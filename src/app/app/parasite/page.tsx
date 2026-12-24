import Link from "next/link";
import { Metric, Panel, StackBar, Icon, Chip } from "@/components/ui";
import { BulkCrawl, SeedAction } from "@/components/actions";
import { FilterBar } from "@/components/filters";
import { ParasiteTable } from "@/components/tables";
import { CATEGORIES, toParasite, VERDICTS } from "@/lib/client";
import { listParasite } from "@/lib/repo";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";

export const metadata = { title: "Parasite Checker" };

export default async function ParasitePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const rows = (await listParasite(user.id, { q: sp.q, status: sp.status, verdict: sp.verdict, category: sp.category })).map(toParasite);
  const all = rows;
  const dist = all.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.verdict]: (acc[r.verdict] ?? 0) + 1 }), {});
  const crawled = all.filter((r) => r.live?.ok).length;
  const avg = Math.round(all.reduce((s, r) => s + r.score, 0) / Math.max(1, all.length));
  const highest = [...all].sort((a, b) => b.score - a.score)[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="label">module 01</div>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">SEO Parasite Checker</h1>
          <p className="mt-1 max-w-2xl text-[0.8rem] leading-relaxed text-mute">
            Grade prospective publishers before placing content. Thorough audits crawl the live page for injected spam, hidden text and open contribution
            surfaces; metric-only runs score the stored Ahrefs profile.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BulkCrawl rows={all.map((r) => ({ id: r.id, rootDomain: r.rootDomain }))} kind="parasite" />
          {!all.length && <SeedAction />}
          <Link href="/app/checker" className="btn btn-primary text-[0.8rem]">
            <Icon name="plus" className="h-4 w-4" /> Run live check
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Tracked publishers" value={all.length} sub={`${crawled} with live crawl evidence`} tone="cyan" />
        <Metric label="Mean parasite risk" value={avg} sub="/100 weighted factor score" tone={avg > 60 ? "toxic" : avg > 40 ? "amber" : "mint"} />
        <Metric label="Risky + toxic" value={(dist.risky ?? 0) + (dist.toxic ?? 0)} sub="exclude from money-anchor outreach" tone="ember" />
        <Metric label="Editorially clean" value={dist.clean ?? 0} sub="safe for placement with review" tone="mint" />
      </div>

      {all.length > 0 && (
        <Panel title="Verdict distribution" subtitle="Hover a segment for counts">
          <StackBar
            height={14}
            segments={[
              { value: dist.clean ?? 0, tone: "mint", label: "Clean" },
              { value: dist.watch ?? 0, tone: "amber", label: "Watch" },
              { value: dist.risky ?? 0, tone: "ember", label: "Risky" },
              { value: dist.toxic ?? 0, tone: "toxic", label: "Toxic" },
              { value: dist.unscored ?? 0, tone: "line", label: "Unscored" },
            ]}
          />
          {highest && (
            <p className="mt-3 text-[0.76rem] text-mute">
              Highest risk: <Link className="link" href={`/app/parasite/${highest.id}`}>{highest.rootDomain}</Link> — {highest.factors[0]?.label ?? "no factors"}
            </p>
          )}
        </Panel>
      )}

      <Panel title="Audit queue" subtitle={`${all.length} publisher${all.length === 1 ? "" : "s"} · sorted by descending risk`} bodyClass="space-y-3 p-3 sm:p-4">
        <FilterBar
          q={sp.q}
          filters={[
            {
              key: "verdict",
              label: "Verdict",
              options: ["clean", "watch", "risky", "toxic", "unscored"].map((v) => ({ value: v, label: VERDICTS[v as keyof typeof VERDICTS].label })),
            },
            { key: "category", label: "Class", options: CATEGORIES.map((c) => ({ value: c, label: c })) },
            { key: "status", label: "Status", options: ["active", "paused", "archived"].map((c) => ({ value: c, label: c })) },
          ]}
        />
        {all.length ? (
          <ParasiteTable rows={rows} />
        ) : (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <Chip tone="mute">empty</Chip>
            <p className="max-w-md text-[0.82rem] text-mute">
              Nothing matches this workspace yet. Add a domain you are considering for parasite-SEO placement, or load the sample workspace to see the
              clustered PBN dataset.
            </p>
            <div className="flex flex-wrap gap-2">
              <SeedAction />
              <Link href="/app/checker" className="btn btn-primary text-[0.8rem]">
                <Icon name="plus" className="h-4 w-4" /> Add first target
              </Link>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
