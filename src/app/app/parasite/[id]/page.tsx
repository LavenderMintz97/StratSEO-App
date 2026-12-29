import { MetricSources } from "@/components/metric-sources";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { parasiteTargets, scans } from "@/db/schema";
import { Bar, Chip, FactorList, Icon, KV, Metric, Panel, ScoreRing, VerdictChip } from "@/components/ui";
import { DeleteAction, ScanAction, SyncAction } from "@/components/actions";
import { ParasiteForm } from "@/components/forms";
import { LiveCrawlReport } from "@/components/live-report";
import { ago, fmt, toParasite, toScan, VERDICTS, VERDICT_BLOBS } from "@/lib/client";
import { bad } from "@/lib/api-helpers";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";

export default async function ParasiteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const row = (
    await db.select().from(parasiteTargets).where(and(eq(parasiteTargets.id, Number(id)), eq(parasiteTargets.userId, user.id))).limit(1)
  )[0];
  if (!row) {
    return (
      <Panel title="Target not found">
        <p className="text-[0.82rem] text-mute">
          That record does not exist in your workspace. <Link className="link" href="/app/parasite">Back to the checker</Link>.
        </p>
      </Panel>
    );
  }
  const history = (await db
    .select()
    .from(scans)
    .where(and(eq(scans.userId, user.id), eq(scans.entityType, "parasite"), eq(scans.entityId, row.id)))
    .orderBy(desc(scans.createdAt))
    .limit(12)).map(toScan);

  const t = toParasite(row);
  const verdict = VERDICTS[t.verdict] ?? VERDICTS.unscored;
  const demand = t.dr && t.monthlyTraffic !== null ? t.monthlyTraffic / Math.max(1, t.dr) : null;

  void bad;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="label">
            <Link href="/app/parasite" className="hover:text-fog">parasite checker</Link> / {t.rootDomain}
          </div>
          <h1 className="mt-1 truncate font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">{t.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <VerdictChip verdict={t.verdict} score={t.score} />
            <Chip tone="mute">{t.category}</Chip>
            <Chip tone={t.status === "active" ? "cyan" : "mute"}>{t.status}</Chip>
            <Chip tone={t.source === "mcp" ? "iris" : "mute"}>source: {t.source}</Chip>
            <span className="mono text-[0.7rem] text-dim">
              last audit {ago(t.lastScannedAt)} · added {ago(t.createdAt)}
            </span>
          </div>
          <a href={t.url} target="_blank" rel="noreferrer" className="mono mt-2 inline-flex items-center gap-1.5 text-[0.76rem] text-cyan hover:underline">
            {t.url} <Icon name="out" className="h-3 w-3" />
          </a>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ScanAction kind="parasite" id={t.id} />
          <SyncAction kind="parasite" id={t.id} />
          <DeleteAction kind="parasite" id={t.id} backTo="/app/parasite" />
        </div>
      </div>

      <section className="panel p-5">
        <div className="grid gap-5 lg:grid-cols-[180px_1fr]">
          <div className="flex flex-col items-center gap-2">
            {t.verdict === "unscored" ? <span className="text-mute">Not scored</span> : <ScoreRing score={t.score} size={120} stroke={9} />}
            <div className="label">page review indicators</div>
            <p className="mt-1 text-center text-[0.76rem] leading-relaxed text-mute">{VERDICT_BLOBS[t.verdict]}</p>
          </div>
          <div className="space-y-4">
            <MetricSources data={t.metricProvenance} />
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <Metric label="DR" value={fmt(t.dr)} sub={`UR ${fmt(t.ur)}`} tone="cyan" />
              <Metric label="Spam Score" value={fmt(t.spamScore)} sub="manual input, not Ahrefs" tone={(t.spamScore ?? 0) >= 18 ? "toxic" : "mint"} />
              <Metric label="Organic traffic estimate" value={fmt(t.monthlyTraffic)} sub={demand !== null ? `${demand.toFixed(1)} estimated visits / DR` : "no demand data"} tone={demand !== null && demand < 2 ? "ember" : "mint"} />
              <Metric label="Domain age" value={t.ageYears !== null ? `${t.ageYears}y` : "—"} sub={t.cms ?? "platform unknown"} tone={t.ageYears !== null && t.ageYears < 2 ? "amber" : "mint"} />
              <Metric label="Ref domains" value={fmt(t.referringDomains)} sub={`dofollow out ${fmt(t.dofollowRatio)}%`} tone="iris" />
            </div>

            <div>
              <div className="label mb-2">Uncalibrated page observations</div>
              <FactorList factors={t.factors} />
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <LiveCrawlReport live={t.live} url={t.url} />

        <div className="space-y-4">
          <Panel title="Recommendations" subtitle="Generated from the active factor set">
            <ul className="space-y-2.5">
              {t.recommendations.length ? (
                t.recommendations.map((r, i) => (
                  <li key={i} className="flex gap-2.5 text-[0.8rem] leading-relaxed text-fog">
                    <span className="mono mt-0.5 h-5 w-5 shrink-0 rounded border border-[rgba(79,227,176,0.35)] text-center text-[0.66rem] leading-5 text-mint">{i + 1}</span>
                    {r}
                  </li>
                ))
              ) : (
                <li className="text-[0.8rem] text-mute">Run an audit to generate recommendations.</li>
              )}
            </ul>
          </Panel>

          <Panel title="Profile & evidence ledger">
            <div className="space-y-1">
              <KV k="Root domain" v={t.rootDomain} />
              <KV k="Tags" v={t.tags || "—"} />
              <KV k="Guest posts" v={t.guestPosts ? "accepted" : "no"} />
              <KV k="Comments" v={t.commentsOpen ? "open" : "closed"} />
              <KV k="TF / CF" v={`${fmt(t.trustFlow)} / ${fmt(t.citationFlow)}`} />
              <KV k="Traffic value" v={t.trafficValue !== null ? `$${fmt(t.trafficValue)}` : "—"} />
              <KV k="Foreign traffic" v={t.foreignTrafficPct !== null ? `${t.foreignTrafficPct}%` : "—"} />
            </div>
            {t.manualFlags.length > 0 && (
              <div className="mt-3">
                <div className="label mb-1.5">Manual flags</div>
                <div className="flex flex-wrap gap-1.5">
                  {t.manualFlags.map((f) => (
                    <Chip key={f} tone="toxic">{f}</Chip>
                  ))}
                </div>
              </div>
            )}
            {t.notes && (
              <div className="mt-3">
                <div className="label mb-1.5">Analyst notes</div>
                <p className="whitespace-pre-wrap text-[0.78rem] leading-relaxed text-mute">{t.notes}</p>
              </div>
            )}
            <div className="mt-3">
              <Bar value={t.score} />
            </div>
          </Panel>

          <Panel title="Audit trail" subtitle={`${history.length} recorded runs`}>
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
              <p className="text-[0.8rem] text-mute">No runs recorded for this target yet.</p>
            )}
          </Panel>
        </div>
      </div>

      <Panel title="Edit target" subtitle="Changing any metric re-runs the model and appends an audit-trail entry.">
        <ParasiteForm mode="edit" initial={t} backTo={`/app/parasite/${t.id}`} />
      </Panel>
    </div>
  );
}
