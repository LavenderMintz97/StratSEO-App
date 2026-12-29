import Link from "next/link";
import { Chip, FactorList, Icon, Metric, Panel, ScoreBadge, StackBar, VerdictChip } from "@/components/ui";
import { SeedAction } from "@/components/actions";
import { ago, scoreTone, toBacklink, toParasite, toScan, VERDICTS } from "@/lib/client";
import { requirePageUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";

const seg = (dist: Record<string, number>, key: string, tone: string) => ({ value: dist[key] ?? 0, tone, label: key });

export default async function OverviewPage() {
  const { user, stats } = await requirePageUser();
  const { parasite, links, scanRows, conns, parasiteDist, linkDist, avgParasite, avgLink, ipClusters, templateClusters, toxicValueAtRisk } = stats;

  const targets = parasite.map(toParasite);
  const backlinkViews = links.map(toBacklink);
  const recentScans = scanRows.map(toScan);
  const activeConn = conns.find((c) => c.enabled) ?? null;
  const empty = !targets.length && !backlinkViews.length;

  const topThreats = [...targets].sort((a, b) => b.score - a.score).slice(0, 6);
  const toxicLinks = [...backlinkViews].sort((a, b) => b.score - a.score).slice(0, 6);
  const moneyAnchorShare =
    backlinkViews.length
      ? Math.round((backlinkViews.filter((l) => l.anchorType === "exact" || l.anchorType === "generic").length / backlinkViews.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <section className="panel relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(79,227,176,0.16),transparent_65%)]" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="label">YOUR SEO INTELLIGENCE WORKSPACE</div>
            <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.55rem] font-bold leading-tight tracking-tight">
              Make every link decision count.
            </h1>
            <p className="mt-1.5 max-w-2xl text-[0.82rem] leading-relaxed text-mute">
              Investigate publishers, review backlink signals, and turn evidence into a clear strategy for your clients.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/app/profile" className="btn btn-primary text-[0.8rem]">
              <Icon name="link" className="h-4 w-4" /> Analyze a domain
            </Link>
            <Link href="/app/parasite/new" className="btn text-[0.8rem]">
              <Icon name="plus" className="h-4 w-4" /> Parasite target
            </Link>
            <Link href="/app/backlinks/new" className="btn text-[0.8rem]">
              <Icon name="link" className="h-4 w-4 text-ember" /> Backlink
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Metric label="Publishers tracked" value={targets.length} sub={`${targets.filter((t) => t.live).length} deep-crawled`} tone="cyan" />
          <Metric label="Backlinks tracked" value={backlinkViews.length} sub={`${backlinkViews.filter((l) => l.score >= 60).length} flagged for review`} tone="ember" />
          <Metric label="Avg parasite risk" value={avgParasite} sub={`/100 across ${targets.length} domains`} tone={scoreTone(avgParasite)} />
          <Metric label="Avg page review score" value={avgLink} sub={`${moneyAnchorShare}% money anchors`} tone={scoreTone(avgLink)} />
          <Metric label="Spend on flagged links" value={`$${toxicValueAtRisk.toLocaleString()}`} sub="review indicators ≥ 60; not a loss estimate" tone="toxic" />
        </div>
      </section>

      {empty ? (
        <Panel title="No audit data yet" subtitle="Create your first parasite target and backlink, or load a synthetic example workspace. Example records are invented and are not live backlink data.">
          <div className="flex flex-wrap items-center gap-3">
            <SeedAction />
            <Link href="/app/parasite/new" className="btn text-[0.8rem]">
              <Icon name="plus" className="h-4 w-4 text-mint" /> Start from scratch
            </Link>
            <Link href="/app/integrations" className="btn text-[0.8rem]">
              <Icon name="plug" className="h-4 w-4 text-iris" /> Connect Ahrefs MCP
            </Link>
          </div>
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Publisher risk mix" subtitle="Parasite audit verdicts across tracked publishers">
            <StackBar
              height={12}
              segments={[
                seg(parasiteDist, "clean", "mint"),
                seg(parasiteDist, "watch", "amber"),
                seg(parasiteDist, "risky", "ember"),
                seg(parasiteDist, "toxic", "toxic"),
                seg(parasiteDist, "unscored", "line"),
              ]}
            />
            <ul className="mt-3 space-y-1.5">
              {(["clean", "watch", "risky", "toxic", "unscored"] as const).map((k) => (
                <li key={k} className="flex items-center justify-between text-[0.78rem]">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: `var(--color-${VERDICTS[k].tone === "mute" ? "dim" : VERDICTS[k].tone})` }} />
                    {VERDICTS[k].label}
                  </span>
                  <span className="mono text-mute">{parasiteDist[k] ?? 0}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Link profile risk" subtitle="Uncalibrated page-review indicators across tracked links">
            <StackBar
              height={12}
              segments={[
                seg(linkDist, "clean", "mint"),
                seg(linkDist, "watch", "amber"),
                seg(linkDist, "risky", "ember"),
                seg(linkDist, "toxic", "toxic"),
                seg(linkDist, "unscored", "line"),
              ]}
            />
            <ul className="mt-3 space-y-1.5">
              {(["clean", "watch", "risky", "toxic", "unscored"] as const).map((k) => (
                <li key={k} className="flex items-center justify-between text-[0.78rem]">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: `var(--color-${VERDICTS[k].tone === "mute" ? "dim" : VERDICTS[k].tone})` }} />
                    {VERDICTS[k].label}
                  </span>
                  <span className="mono text-mute">{linkDist[k] ?? 0}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center gap-2 text-[0.72rem] text-dim">
              <Icon name="alert" className="h-3.5 w-3.5 text-toxic" />
              {ipClusters.length} shared-IP network{ipClusters.length === 1 ? "" : "s"} detected in your graph
            </div>
          </Panel>

          <Panel
            title="Ahrefs MCP connection"
            subtitle={activeConn ? `Active: ${activeConn.name}` : "No enabled connection"}
            right={
              <Link href="/app/integrations" className="btn !py-1.5 text-[0.72rem]">
                Manage
              </Link>
            }
          >
            {activeConn ? (
              <div className="space-y-2">
                <div className="mono break-all text-[0.74rem] text-cyan">{activeConn.baseUrl}</div>
                <div className="flex flex-wrap gap-2">
                  <Chip tone={activeConn.lastStatus === "error" ? "toxic" : "mint"}>{activeConn.lastStatus}</Chip>
                  <Chip tone="iris">{activeConn.toolCount} tools</Chip>
                  <Chip tone={activeConn.authToken ? "cyan" : "amber"}>{activeConn.authToken ? "token stored" : "not configured"}</Chip>
                </div>
                <p className="text-[0.75rem] leading-relaxed text-mute">
                  {activeConn.lastError
                    ? `Last error: ${activeConn.lastError}`
                    : "Metric sync uses the public Ahrefs API. You can also import results from a supported MCP client."}
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-[0.78rem] text-mute">
                <p>Import results from an Ahrefs-connected MCP client, or configure API access for live requests.</p>
                <Link href="/app/integrations" className="btn btn-primary !py-1.5 text-[0.74rem]">
                  <Icon name="plug" className="h-3.5 w-3.5" /> Configure connection
                </Link>
              </div>
            )}
          </Panel>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Highest parasite risk"
          subtitle="Publishers most likely to be deindexed or already carrying injected spam"
          right={
            <Link href="/app/parasite" className="btn !py-1.5 text-[0.72rem]">
              Open checker
            </Link>
          }
        >
          {topThreats.length ? (
            <ul className="space-y-2.5">
              {topThreats.map((t) => (
                <li key={t.id} className="flex items-center gap-3">
                  <ScoreBadge score={t.score} size={36} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/parasite/${t.id}`} className="block truncate text-[0.84rem] font-medium text-fog hover:text-cyan">
                      {t.rootDomain}
                    </Link>
                    <div className="truncate text-[0.72rem] text-dim">{t.factors[0]?.detail ?? t.category}</div>
                  </div>
                  <VerdictChip verdict={t.verdict} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.8rem] text-mute">Nothing tracked yet.</p>
          )}
        </Panel>

        <Panel
          title="Links with the most review signals"
          subtitle="Page-level signals to investigate; not proof of a network"
          right={
            <Link href="/app/backlinks" className="btn !py-1.5 text-[0.72rem]">
              Open checker
            </Link>
          }
        >
          {toxicLinks.length ? (
            <ul className="space-y-2.5">
              {toxicLinks.map((l) => (
                <li key={l.id} className="flex items-center gap-3">
                  <ScoreBadge score={l.score} size={36} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/backlinks/${l.id}`} className="block truncate text-[0.84rem] font-medium text-fog hover:text-cyan">
                      {l.sourceDomain}
                    </Link>
                    <div className="mono truncate text-[0.72rem] text-dim">“{l.anchorText}” · {l.placement} · {l.ipBlock ?? "ip unknown"}</div>
                  </div>
                  <VerdictChip verdict={l.verdict} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.8rem] text-mute">No links tracked yet.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Footprint clusters" subtitle="Shared infrastructure across tracked sources" className="lg:col-span-2">
          {ipClusters.length || templateClusters.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="label mb-2">IP /24 blocks</div>
                <ul className="space-y-2">
                  {ipClusters.slice(0, 5).map((c) => (
                    <li key={c.key} className="panel-flat px-3 py-2">
                      <div className="flex items-center justify-between">
                        <span className="mono text-[0.76rem] text-ember">{c.key}</span>
                        <span className="mono text-[0.72rem] text-dim">{c.domains.length} domains</span>
                      </div>
                      <div className="mt-1 truncate text-[0.7rem] text-mute">{c.domains.slice(0, 6).join(", ")}</div>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="label mb-2">Template fingerprints</div>
                <ul className="space-y-2">
                  {templateClusters.slice(0, 5).map((c) => (
                    <li key={c.key} className="panel-flat px-3 py-2">
                      <div className="flex items-center justify-between">
                        <span className="mono text-[0.76rem] text-iris">{c.key}</span>
                        <span className="mono text-[0.72rem] text-dim">{c.domains.length} domains</span>
                      </div>
                      <div className="mt-1 truncate text-[0.7rem] text-mute">{c.domains.slice(0, 6).join(", ")}</div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-[0.8rem] text-mute">No infrastructure overlap detected — either the graph is clean or IP/template fields are missing.</p>
          )}
          <Link href="/app/networks" className="btn mt-4 text-[0.78rem]">
            <Icon name="network" className="h-4 w-4 text-cyan" /> Full network analysis
          </Link>
        </Panel>

        <Panel title="Audit trail" subtitle="Most recent scoring runs" right={<Link href="/app/reports" className="btn !py-1.5 text-[0.72rem]">Reports</Link>}>
          {recentScans.length ? (
            <ol className="space-y-3">
              {recentScans.slice(0, 7).map((s) => (
                <li key={s.id} className="flex gap-3">
                  <span
                    className="mono mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md text-[0.66rem]"
                    style={{ color: `var(--color-${scoreTone(s.score)})`, border: "1px solid var(--color-line)" }}
                  >
                    {s.score}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[0.78rem] text-fog">
                      {s.entityLabel} <span className="chip tone-mute ml-1">{s.kind}</span>
                    </div>
                    <p className="mt-0.5 text-[0.7rem] leading-relaxed text-dim">{s.summary}</p>
                    <div className="mono text-[0.65rem] text-dim">{ago(s.createdAt)}</div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[0.8rem] text-mute">Audit trail is empty.</p>
          )}
        </Panel>
      </div>

      {targets[0] && (
        <Panel title="Factor breakdown — top risk publisher" subtitle={`Why ${targets[0].rootDomain} scores ${targets[0].score}/100`}>
          <FactorList factors={targets[0].factors} />
        </Panel>
      )}
    </div>
  );
}
