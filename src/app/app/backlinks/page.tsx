import Link from "next/link";
import { BacklinkTable } from "@/components/tables";
import { FilterBar } from "@/components/filters";
import { BulkCrawl, RescoreAllAction, SeedAction } from "@/components/actions";
import { Chip, Metric, Panel, StackBar, Icon } from "@/components/ui";
import { ago, fmt, toBacklink, VERDICTS } from "@/lib/client";
import { listBacklinks, networkClusters } from "@/lib/repo";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";
export const metadata = { title: "PBN Backlink Checker" };

export default async function BacklinksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const rows = (await listBacklinks(user.id, { q: sp.q, status: sp.status, verdict: sp.verdict, rel: sp.rel })).map(toBacklink);
  const clusters = await networkClusters(user.id);

  const dist = rows.reduce<Record<string, number>>((a, r) => ({ ...a, [r.verdict]: (a[r.verdict] ?? 0) + 1 }), {});
  const spend = rows.reduce((s, r) => s + (r.price ?? 0), 0);
  const wasted = rows.filter((r) => r.score >= 60).reduce((s, r) => s + (r.price ?? 0), 0);
  const exactShare = rows.length ? Math.round((rows.filter((r) => r.anchorType === "exact").length / rows.length) * 100) : 0;
  const avg = Math.round(rows.reduce((s, r) => s + r.score, 0) / Math.max(1, rows.length));
  const clustered = clusters.rows.filter((r) => (clusters.byIp.get(r.ipBlock ?? "")?.length ?? 0) > 1).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="label">module 02</div>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">PBN &amp; Backlink Spam Checker</h1>
          <p className="mt-1 max-w-2xl text-[0.82rem] leading-relaxed text-mute">
            Every acquired link scored for PBN likelihood — anchor risk, placement, index churn, metric contradictions and shared infrastructure across the
            whole graph.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BulkCrawl rows={rows.map((r) => ({ id: r.id, sourceDomain: r.sourceDomain }))} kind="backlinks" />
          <RescoreAllAction count={rows.length} />
          <Link href="/app/checker?mode=backlink" className="btn btn-primary text-[0.8rem]">
            <Icon name="plus" className="h-4 w-4" /> Check a backlink
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Metric label="Links tracked" value={rows.length} sub={`${rows.filter((r) => r.live?.ok).length} crawled`} tone="cyan" />
        <Metric label="Mean PBN likelihood" value={avg} sub="/100" tone={avg > 60 ? "toxic" : avg > 40 ? "amber" : "mint"} />
        <Metric label="More indicators to review" value={dist.toxic ?? 0} sub={`+ ${dist.risky ?? 0} additional review`} tone="ember" />
        <Metric label="Exact-match anchors" value={`${exactShare}%`} sub="of tracked links" tone={exactShare > 40 ? "toxic" : "mint"} />
        <Metric label="Spend at risk" value={`$${wasted.toLocaleString()}`} sub={`of $${spend.toLocaleString()} invested`} tone="toxic" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Link verdict mix" className="lg:col-span-2">
          <StackBar
            height={14}
            segments={[
              { value: dist.clean ?? 0, tone: "mint", label: "Clean" },
              { value: dist.watch ?? 0, tone: "amber", label: "Watch" },
              { value: dist.risky ?? 0, tone: "ember", label: "Risky" },
              { value: dist.toxic ?? 0, tone: "toxic", label: "Toxic" },
            ]}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {(["clean", "watch", "risky", "toxic"] as const).map((k) => (
              <Chip key={k} tone={VERDICTS[k].tone}>
                {VERDICTS[k].label}: {dist[k] ?? 0}
              </Chip>
            ))}
          </div>
        </Panel>
        <Panel title="Footprint exposure" subtitle="Links sharing infrastructure with another tracked source" right={<Link href="/app/networks" className="btn !py-1.5 text-[0.72rem]">Networks</Link>}>
          <Metric label="Clustered links" value={clustered} sub={`across ${clusters.byIp.size} IP blocks`} tone={clustered > rows.length / 2 ? "toxic" : "amber"} />
          <div className="mt-3 space-y-1.5">
            {[...clusters.byTemplate.entries()]
              .filter(([, v]) => new Set(v).size > 1)
              .slice(0, 4)
              .map(([k, v]) => (
                <div key={k} className="flex items-center justify-between text-[0.75rem]">
                  <span className="mono text-iris">{k}</span>
                  <span className="mono text-dim">{new Set(v).size} domains</span>
                </div>
              ))}
            {[...clusters.byTemplate.entries()].filter(([, v]) => new Set(v).size > 1).length === 0 && (
              <p className="text-[0.76rem] text-mute">No shared template hashes recorded.</p>
            )}
          </div>
        </Panel>
      </div>

      <Panel title="Backlink ledger" subtitle={`${rows.length} links · sorted by descending PBN likelihood`} bodyClass="space-y-3 p-3 sm:p-4">
        <FilterBar
          q={sp.q}
          searchLabel="Search source, anchor, target"
          filters={[
            { key: "verdict", label: "Verdict", options: ["clean", "watch", "risky", "toxic", "unscored"].map((v) => ({ value: v, label: VERDICTS[v as keyof typeof VERDICTS].label })) },
            { key: "status", label: "Pipeline", options: ["candidate", "acquired", "live", "dropped", "rejected"].map((v) => ({ value: v, label: v })) },
            { key: "rel", label: "Rel", options: ["dofollow", "nofollow", "sponsored", "ugc"].map((v) => ({ value: v, label: v })) },
          ]}
        />
        {rows.length ? (
          <BacklinkTable rows={rows} />
        ) : (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <Chip tone="mute">empty</Chip>
            <p className="max-w-md text-[0.76rem] text-mute">
              No links tracked. Add a placement you are considering buying, or load the sample workspace — it includes a 4-domain cluster sharing a /24 block, a
              registrar and a template hash.
            </p>
            <div className="flex flex-wrap gap-2">
              <SeedAction />
              <Link href="/app/checker?mode=backlink" className="btn btn-primary text-[0.8rem]">
                <Icon name="plus" className="h-4 w-4" /> Add first link
              </Link>
            </div>
          </div>
        )}
      </Panel>

      {rows.length > 0 && (
        <Panel title="Cheapest risk" subtitle="Highest spend sitting on the worst-scoring links">
          <ul className="space-y-2">
            {[...rows]
              .sort((a, b) => (b.price ?? 0) * b.score - (a.price ?? 0) * a.score)
              .slice(0, 5)
              .map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 border-b border-[rgba(31,47,66,0.5)] pb-2 last:border-0">
                  <span className="mono w-20 text-[0.76rem] text-ember">${fmt(r.price)}</span>
                  <Link href={`/app/backlinks/${r.id}`} className="mono flex-1 truncate text-[0.78rem] text-fog hover:text-cyan">
                    {r.sourceDomain}
                  </Link>
                  <span className="truncate text-[0.74rem] text-mute">“{r.anchorText}”</span>
                  <span className="mono text-[0.7rem] text-dim">{ago(r.lastCheckedAt)}</span>
                  <Chip tone={r.score >= 60 ? "toxic" : "amber"}>{r.score}/100</Chip>
                </li>
              ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
