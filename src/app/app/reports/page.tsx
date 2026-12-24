import Link from "next/link";
import { Chip, FactorList, Icon, Metric, Panel, StackBar, VerdictChip } from "@/components/ui";
import { PrintButton } from "@/components/print";
import { ago, fmt, toBacklink, toParasite, toScan, VERDICTS } from "@/lib/client";
import { requireUser } from "@/lib/page-helpers";
import { db } from "@/db";
import { backlinks, parasiteTargets, scans } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports & Export" };

export default async function ReportsPage() {
  const user = await requireUser();
  const [parasite, links, history] = await Promise.all([
    db.select().from(parasiteTargets).where(eq(parasiteTargets.userId, user.id)),
    db.select().from(backlinks).where(eq(backlinks.userId, user.id)),
    db.select().from(scans).where(eq(scans.userId, user.id)).orderBy(desc(scans.createdAt)).limit(24),
  ]);
  const targets = parasite.map(toParasite);
  const rows = links.map(toBacklink);

  const toxicLinks = rows.filter((r) => r.score >= 60);
  const riskyPublishers = targets.filter((t) => t.score >= 50);
  const spend = rows.reduce((s, r) => s + (r.price ?? 0), 0);
  const atRisk = toxicLinks.reduce((s, r) => s + (r.price ?? 0), 0);
  const dist = rows.reduce<Record<string, number>>((a, r) => ({ ...a, [r.verdict]: (a[r.verdict] ?? 0) + 1 }), {});
  const tdist = targets.reduce<Record<string, number>>((a, r) => ({ ...a, [r.verdict]: (a[r.verdict] ?? 0) + 1 }), {});

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <div className="label">module 05</div>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">Audit report &amp; exports</h1>
          <p className="mt-1 max-w-2xl text-[0.82rem] leading-relaxed text-mute">
            Generated {new Date().toLocaleString()} from {targets.length} publishers and {rows.length} backlinks. Every number below traces back to a weighted
            factor stored on the record.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a className="btn text-[0.78rem]" href="/api/export?format=csv">
            <Icon name="download" className="h-4 w-4 text-cyan" /> CSV
          </a>
          <a className="btn text-[0.78rem]" href="/api/export?format=json">
            <Icon name="download" className="h-4 w-4 text-iris" /> JSON
          </a>
          <a className="btn text-[0.78rem]" href="/api/export?format=disavow">
            <Icon name="download" className="h-4 w-4 text-toxic" /> Disavow .txt
          </a>
          <PrintButton />
        </div>
      </div>

      <section className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">executive summary</div>
            <h2 className="mt-1 font-[family-name:var(--font-display)] text-[1.15rem] font-semibold">Link profile health</h2>
          </div>
          <Chip tone={atRisk > spend * 0.3 ? "toxic" : "amber"}>{spend ? Math.round((atRisk / spend) * 100) : 0}% of spend on disavow-grade links</Chip>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Metric label="Publishers" value={targets.length} sub={`${targets.filter((t) => t.live?.ok).length} deep-crawled`} tone="cyan" />
          <Metric label="Risky publishers" value={riskyPublishers.length} sub="score ≥ 50" tone="ember" />
          <Metric label="Backlinks" value={rows.length} sub={`${rows.filter((r) => r.siteWide).length} site-wide`} tone="iris" />
          <Metric label="Disavow-grade" value={toxicLinks.length} sub="score ≥ 60" tone="toxic" />
          <Metric label="Invested" value={`$${spend.toLocaleString()}`} tone="mint" />
          <Metric label="At risk" value={`$${atRisk.toLocaleString()}`} sub="reclaimable spend" tone="toxic" />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <div className="label mb-2">Publisher verdicts</div>
            <StackBar
              height={12}
              segments={[
                { value: tdist.clean ?? 0, tone: "mint", label: "clean" },
                { value: tdist.watch ?? 0, tone: "amber", label: "watch" },
                { value: tdist.risky ?? 0, tone: "ember", label: "risky" },
                { value: tdist.toxic ?? 0, tone: "toxic", label: "toxic" },
              ]}
            />
          </div>
          <div>
            <div className="label mb-2">Link verdicts</div>
            <StackBar
              height={12}
              segments={[
                { value: dist.clean ?? 0, tone: "mint", label: "clean" },
                { value: dist.watch ?? 0, tone: "amber", label: "watch" },
                { value: dist.risky ?? 0, tone: "ember", label: "risky" },
                { value: dist.toxic ?? 0, tone: "toxic", label: "toxic" },
              ]}
            />
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Publisher recommendations" subtitle="Actions per high-risk placement opportunity">
          {riskyPublishers.length ? (
            <ul className="space-y-3">
              {riskyPublishers.slice(0, 6).map((t) => (
                <li key={t.id} className="panel-flat p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/app/parasite/${t.id}`} className="mono truncate text-[0.8rem] text-fog hover:text-cyan">{t.rootDomain}</Link>
                    <VerdictChip verdict={t.verdict} score={t.score} />
                  </div>
                  <p className="mt-1.5 text-[0.74rem] leading-relaxed text-mute">{t.recommendations[0] ?? "No recommendation recorded."}</p>
                  <div className="mono mt-1.5 text-[0.68rem] text-dim">top factor: {t.factors[0]?.label ?? "—"} · +{t.factors[0]?.points ?? 0}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.8rem] text-mute">No publishers at or above the risk threshold.</p>
          )}
        </Panel>

        <Panel title="Disavow shortlist" subtitle="Links scoring ≥ 60 with the dominant evidence">
          {toxicLinks.length ? (
            <ul className="space-y-3">
              {toxicLinks.slice(0, 6).map((r) => (
                <li key={r.id} className="panel-flat p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/app/backlinks/${r.id}`} className="mono truncate text-[0.8rem] text-fog hover:text-cyan">{r.sourceDomain}</Link>
                    <span className="flex items-center gap-2">
                      <span className="mono text-[0.7rem] text-dim">${fmt(r.price)}</span>
                      <VerdictChip verdict={r.verdict} score={r.score} />
                    </span>
                  </div>
                  <div className="mono mt-1 truncate text-[0.7rem] text-toxic">“{r.anchorText}” · {r.placement} · {r.ipBlock ?? "no ip"}</div>
                  <p className="mt-1.5 text-[0.72rem] leading-relaxed text-mute">{r.factors[0]?.detail}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.8rem] text-mint">Nothing in the profile reaches the disavow threshold.</p>
          )}
          <pre className="mono mt-3 max-h-40 overflow-auto rounded-lg border border-[color:var(--color-line)] bg-[rgba(4,8,12,0.75)] p-3 text-[0.68rem] leading-relaxed text-toxic">
{toxicLinks.length
  ? ["# paste into Google Search Console → Disavow Links", ...toxicLinks.map((l) => `domain:${l.sourceDomain}`)].join("\n")
  : "# no entries"}
          </pre>
        </Panel>
      </div>

      {targets[0] && (
        <Panel title={`Deepest audit — ${targets[0].rootDomain}`} subtitle="Full factor table, suitable for a client appendix">
          <FactorList factors={targets[0].factors} />
        </Panel>
      )}

      <Panel title="Activity log" subtitle={`${history.length} most recent audit runs`} right={<Link href="/app/settings" className="btn !py-1.5 text-[0.72rem]">Data controls</Link>}>
        {history.length ? (
          <div className="scroll-x">
            <table className="w-full min-w-[720px] border-collapse text-[0.78rem]">
              <thead>
                <tr className="border-b border-[color:var(--color-line)]">
                  {["When", "Entity", "Type", "Score", "Verdict", "Summary"].map((h) => (
                    <th key={h} className="label whitespace-nowrap px-2 py-1.5 text-left font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((s) => {
                  const v = toScan(s);
                  return (
                    <tr key={v.id} className="table-row">
                      <td className="mono whitespace-nowrap px-2 py-2 text-[0.7rem] text-dim">{ago(v.createdAt)}</td>
                      <td className="px-2 py-2">
                        <Link className="mono text-[0.74rem] text-fog hover:text-cyan" href={`/app/${v.entityType === "parasite" ? "parasite" : "backlinks"}/${v.entityId}`}>
                          {v.entityLabel}
                        </Link>
                      </td>
                      <td className="px-2 py-2"><Chip tone="mute">{v.kind}</Chip></td>
                      <td className="mono px-2 py-2">{v.score}</td>
                      <td className="px-2 py-2"><VerdictChip verdict={v.verdict} /></td>
                      <td className="px-2 py-2 text-[0.72rem] text-mute">{v.summary}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[0.8rem] text-mute">No audit runs recorded yet.</p>
        )}
      </Panel>
    </div>
  );
}
