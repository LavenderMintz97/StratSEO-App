import { MetricSources } from "@/components/metric-sources";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { backlinks, scans } from "@/db/schema";
import { Bar, Chip, FactorList, Icon, KV, Metric, Panel, ScoreRing, VerdictChip } from "@/components/ui";
import { DeleteAction, ScanAction, SyncAction } from "@/components/actions";
import { BacklinkForm } from "@/components/forms";
import { LiveCrawlReport } from "@/components/live-report";
import { ago, fmt, toBacklink, toScan, VERDICTS, VERDICT_BLOBS } from "@/lib/client";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";

export default async function BacklinkDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const row = (
    await db.select().from(backlinks).where(and(eq(backlinks.id, Number(id)), eq(backlinks.userId, user.id))).limit(1)
  )[0];
  if (!row)
    return (
      <Panel title="Backlink not found">
        <p className="text-[0.82rem] text-mute">
          That link is not in your workspace. <Link className="link" href="/app/backlinks">Back to the checker</Link>.
        </p>
      </Panel>
    );

  const history = (await db
    .select()
    .from(scans)
    .where(and(eq(scans.userId, user.id), eq(scans.entityType, "backlink"), eq(scans.entityId, row.id)))
    .orderBy(desc(scans.createdAt))
    .limit(12)).map(toScan);
  const siblings = row.ipBlock
    ? (await db.select().from(backlinks).where(and(eq(backlinks.userId, user.id), eq(backlinks.ipBlock, row.ipBlock)))).map(toBacklink)
    : [];
  const twins = row.templateHash
    ? (await db.select().from(backlinks).where(and(eq(backlinks.userId, user.id), eq(backlinks.templateHash, row.templateHash)))).map(toBacklink)
    : [];

  const l = toBacklink(row);
  const verdict = VERDICTS[l.verdict] ?? VERDICTS.unscored;
  const demand = l.dr && l.monthlyTraffic !== null ? l.monthlyTraffic / Math.max(1, l.dr) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="label">
            <Link href="/app/backlinks" className="hover:text-fog">pbn checker</Link> / {l.sourceDomain}
          </div>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">
            <span className="mono break-all">{l.anchorText || "no anchor recorded"}</span>
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <VerdictChip verdict={l.verdict} score={l.score} />
            <Chip tone="mute">{l.placement.replace(/_/g, " ")}</Chip>
            <Chip tone={l.rel === "dofollow" ? "amber" : "mint"}>{l.rel}</Chip>
            <Chip tone={l.siteWide ? "ember" : "mute"}>{l.siteWide ? "site-wide" : "in-page"}</Chip>
            <Chip tone={l.indexed == null ? "mute" : l.indexed ? "mint" : "toxic"}>{l.indexed == null ? "indexation not verified" : l.indexed ? "indexed (manually reported)" : "not indexed (manually reported)"}</Chip>
            <span className="mono text-[0.7rem] text-dim">last check {ago(l.lastCheckedAt)} · added {ago(l.createdAt)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ScanAction kind="backlinks" id={l.id} label="Thorough check" />
          <SyncAction kind="backlink" id={l.id} />
          <DeleteAction kind="backlinks" id={l.id} backTo="/app/backlinks" />
        </div>
      </div>

      <section className="panel p-5">
        <div className="grid gap-5 lg:grid-cols-[180px_1fr]">
          <div className="flex flex-col items-center gap-2">
            {l.verdict === "unscored" ? <span className="text-mute">Not scored</span> : <ScoreRing score={l.score} size={120} stroke={9} />}
            <div className="label">Page review indicators</div>
            <p className="mt-1 text-center text-[0.76rem] leading-relaxed text-mute">{VERDICT_BLOBS[l.verdict]}</p>
          </div>
          <div className="space-y-4">
            <MetricSources data={l.metricProvenance} />
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Metric label="DR" value={fmt(l.dr)} sub={`UR ${fmt(l.ur)}`} tone="cyan" />
              <Metric label="Spam" value={fmt(l.spamScore)} sub="of 30" tone={(l.spamScore ?? 0) >= 18 ? "toxic" : "mint"} />
              <Metric label="Organic traffic estimate" value={fmt(l.monthlyTraffic)} sub={demand !== null ? `${demand.toFixed(1)}/DR` : "—"} tone={demand !== null && demand < 1 ? "ember" : "mint"} />
              <Metric label="Ref domains" value={fmt(l.referringDomains)} sub={`rank ${fmt(l.ahrefsRank)}`} tone="iris" />
              <Metric label="Price" value={l.price !== null ? `$${fmt(l.price)}` : "—"} sub={l.status} tone={l.score >= 60 ? "toxic" : "mint"} />
              <Metric label="Index churn" value={fmt(l.seenCount)} sub="times seen" tone={(l.seenCount ?? 99) < 7 ? "ember" : "mint"} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="panel-flat px-3 py-2.5">
                <div className="label">Link path</div>
                <a className="mono mt-1 block truncate text-[0.74rem] text-cyan hover:underline" href={l.sourceUrl} target="_blank" rel="noreferrer">
                  {l.sourceUrl}
                </a>
                <div className="mono my-1 text-[0.7rem] text-dim">↓ {l.rel} · {l.anchorType} anchor</div>
                <a className="mono block truncate text-[0.74rem] text-mint hover:underline" href={l.targetUrl} target="_blank" rel="noreferrer">
                  {l.targetUrl}
                </a>
              </div>
              <div className="panel-flat px-3 py-2.5">
                <div className="label">Infrastructure footprint</div>
                <KV k="IP block" v={l.ipBlock ?? "—"} />
                <KV k="ASN" v={l.asn ?? "—"} />
                <KV k="Registrar" v={l.registrar ?? "—"} />
                <KV k="Template" v={l.templateHash ?? "—"} />
                <KV k="CMS" v={l.cms ?? "—"} />
              </div>
            </div>

            <div>
              <div className="label mb-2">Uncalibrated page observations</div>
              <FactorList factors={l.factors} />
            </div>
          </div>
        </div>
      </section>

      {l.monitoring && <Panel title="Latest link recheck" subtitle={`Observed ${new Date(l.monitoring.last.checkedAt).toLocaleString()} · static HTML`}><p className="text-sm text-mute">{l.monitoring.previous ? (l.monitoring.changes.length ? l.monitoring.changes.join(" ") : "No changes observed in the checked attributes.") : "Baseline recorded. Run another check to compare."}</p>{l.monitoring.last.candidateDestinations.length>0&&<ul className="mt-2 text-xs text-mute">{l.monitoring.last.candidateDestinations.map(x=><li className="break-all" key={x}>{x}</li>)}</ul>}<p className="mt-2 text-xs text-dim">Not observed does not prove removal. JavaScript-rendered links are not checked; destination candidates use the first 200 observed links.</p></Panel>}
      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <LiveCrawlReport live={l.live} url={l.sourceUrl} />

        <div className="space-y-4">
          {l.linkState && (
            <Panel title="Live link verification">
              <div className="flex items-center gap-3">
                <span className={`grid h-10 w-10 place-items-center rounded-lg border ${l.linkState.found ? "border-[rgba(79,227,176,0.4)] text-mint" : "border-[rgba(255,77,126,0.4)] text-toxic"}`}>
                  <Icon name={l.linkState.found ? "check" : "alert"} className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-[0.85rem] font-medium text-fog">{l.linkState.found ? "Anchor detected on the crawled page" : "Anchor not found in page text"}</div>
                  <div className="mono text-[0.72rem] text-dim">{l.linkState.inAnchorCount} occurrence(s) · {l.linkState.context ?? "no title"}</div>
                </div>
              </div>
            </Panel>
          )}

          <Panel title="Recommendations">
            <ul className="space-y-2.5">
              {l.recommendations.length ? (
                l.recommendations.map((r, i) => (
                  <li key={i} className="flex gap-2.5 text-[0.8rem] leading-relaxed text-fog">
                    <span className="mono mt-0.5 h-5 w-5 shrink-0 rounded border border-[rgba(255,122,69,0.35)] text-center text-[0.66rem] leading-5 text-ember">{i + 1}</span>
                    {r}
                  </li>
                ))
              ) : (
                <li className="text-[0.8rem] text-mute">Run a check to generate actions.</li>
              )}
            </ul>
            {l.flags.length > 0 && (
              <div className="mt-3">
                <div className="label mb-1.5">High-severity flags</div>
                <div className="flex flex-wrap gap-1.5">
                  {l.flags.map((f) => (
                    <Chip key={f} tone="toxic">{f}</Chip>
                  ))}
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Cluster membership" subtitle={`${siblings.length} links share the IP block · ${twins.length} share the template`}>
            {siblings.length + twins.length > 1 ? (
              <ul className="space-y-2">
                {Array.from(new Map([...siblings, ...twins].map((s) => [s.id, s])).values())
                  .slice(0, 8)
                  .map((s) => (
                    <li key={s.id} className="flex items-center gap-2.5">
                      <span className="mono w-16 shrink-0 text-[0.7rem] text-dim">{s.id === l.id ? "this" : s.ipBlock === l.ipBlock ? "IP /24" : "template"}</span>
                      <Link href={`/app/backlinks/${s.id}`} className="mono flex-1 truncate text-[0.76rem] text-fog hover:text-cyan">
                        {s.sourceDomain}
                      </Link>
                      <span className="w-16">
                        <Bar value={s.score} height={4} />
                      </span>
                      <span className="mono w-8 text-right text-[0.72rem]" style={{ color: `var(--color-${s.score >= 60 ? "toxic" : "mint"})` }}>{s.score}</span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-[0.78rem] text-mute">Isolated link — no infrastructure overlap detected with the rest of the graph.</p>
            )}
            <Link href="/app/networks" className="btn mt-3 text-[0.78rem]">
              <Icon name="network" className="h-4 w-4 text-iris" /> Open network analysis
            </Link>
          </Panel>

          <Panel title="Audit trail">
            {history.length ? (
              <ol className="space-y-3">
                {history.map((s) => (
                  <li key={s.id} className="border-b border-[rgba(31,47,66,0.5)] pb-3 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono text-[0.74rem] text-fog">{s.score}/100</span>
                      <span className="flex items-center gap-1.5">
                        <Chip tone="mute">{s.kind}</Chip>
                        <span className="mono text-[0.66rem] text-dim">{ago(s.createdAt)}</span>
                      </span>
                    </div>
                    <p className="mt-1 text-[0.74rem] leading-relaxed text-mute">{s.summary}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-[0.8rem] text-mute">No runs recorded.</p>
            )}
          </Panel>
        </div>
      </div>

      <Panel title="Edit link" subtitle="Metric or footprint changes re-cluster the entire graph automatically.">
        <BacklinkForm mode="edit" initial={l} backTo={`/app/backlinks/${l.id}`} />
      </Panel>
    </div>
  );
}
