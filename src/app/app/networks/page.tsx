import Link from "next/link";
import { Chip, Icon, Metric, Panel, StackBar, VerdictChip, Bar } from "@/components/ui";
import { fmt, scoreTone, toBacklink } from "@/lib/client";
import { networkClusters } from "@/lib/repo";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Network Clusters" };

type Cluster = { key: string; kind: string; domains: string[]; rows: ReturnType<typeof toBacklink>[] };

function build(map: Map<string, string[]>, kind: string, rows: ReturnType<typeof toBacklink>[], field: (r: ReturnType<typeof toBacklink>) => string | null): Cluster[] {
  return [...map.entries()]
    .map(([key, domains]) => {
      const members = rows.filter((r) => field(r) === key);
      return { key, kind, domains: [...new Set(domains)], rows: members };
    })
    .filter((c) => c.domains.length > 1)
    .sort((a, b) => b.domains.length - a.domains.length);
}

export default async function NetworksPage() {
  const user = await requireUser();
  const clusters = await networkClusters(user.id);
  const rows = clusters.rows.map(toBacklink);

  const byIp = build(clusters.byIp, "IP /24", rows, (r) => r.ipBlock);
  const byTemplate = build(clusters.byTemplate, "template", rows, (r) => r.templateHash);
  const byRegistrar = build(clusters.byRegistrar, "registrar", rows, (r) => r.registrar);
  const asnMap = new Map<string, string[]>();
  for (const row of rows) if (row.asn) asnMap.set(row.asn, [...(asnMap.get(row.asn) ?? []), row.sourceDomain]);
  const byAsn = build(asnMap, "asn", rows, (r) => r.asn);
  const all = [...byIp, ...byTemplate, ...byAsn, ...byRegistrar];

  const networkLinks = new Set(all.flatMap((c) => c.rows.map((r) => r.id))).size;
  const memberIds = new Set(all.flatMap(c => c.rows.map(r => r.id)));
  const spend = rows.filter(r => memberIds.has(r.id)).reduce((s, r) => s + (r.price ?? 0), 0);
  const worst = all.map((c) => ({ ...c, avg: Math.round(c.rows.reduce((s, r) => s + r.score, 0) / Math.max(1, c.rows.length)) })).sort((a, b) => b.avg - a.avg);
  const moneyAnchors = rows.filter(r => memberIds.has(r.id) && r.anchorType === "exact").length;

  return (
    <div className="space-y-4">
      <div>
        <div className="label">module 03</div>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">PBN footprint clusters</h1>
        <p className="mt-1 max-w-2xl text-[0.82rem] leading-relaxed text-mute">
          Shared infrastructure is evidence to investigate, not proof of shared ownership. Sources are grouped by C-block, template fingerprint, ASN and registrar — shared CDN and hosting providers can create legitimate overlap.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Metric label="Tracked links" value={rows.length} tone="cyan" />
        <Metric label="Clustered links" value={networkLinks} sub={`${Math.round((networkLinks / Math.max(1, rows.length)) * 100)}% of the graph`} tone={networkLinks > rows.length / 2 ? "toxic" : "amber"} />
        <Metric label="Networks found" value={all.length} sub={`${byIp.length} IP · ${byTemplate.length} template`} tone="iris" />
        <Metric label="Money anchors" value={moneyAnchors} sub="inside clusters" tone="ember" />
        <Metric label="Cluster spend" value={`$${spend.toLocaleString()}`} sub="at collective risk" tone="toxic" />
      </div>

      {rows.length === 0 ? (
        <Panel title="No graph yet">
          <p className="text-[0.8rem] text-mute">
            Add backlinks with IP or template fields populated — <Link className="link" href="/app/backlinks/new">create a link</Link> or{" "}
            <Link className="link" href="/app/parasite">load the sample workspace</Link>.
          </p>
        </Panel>
      ) : worst.length === 0 ? (
        <Panel title="No overlap detected" subtitle="Every tracked source sits on unique infrastructure">
          <p className="text-[0.8rem] leading-relaxed text-mute">
            That usually means the infrastructure columns are empty rather than genuinely clean. Sync DR/IP data through the Ahrefs MCP connection, or fill
            registrar, ASN and template hash while auditing each referring page.
          </p>
        </Panel>
      ) : (
        <div className="space-y-4">
          {worst.map((c) => {
            const exact = c.rows.filter((r) => r.anchorType === "exact").length;
            const siteWide = c.rows.filter((r) => r.siteWide).length;
            return (
              <Panel
                key={`${c.kind}-${c.key}`}
                title={
                  <span className="flex items-center gap-2">
                    <Chip tone={c.avg >= 60 ? "toxic" : c.avg >= 40 ? "amber" : "mint"}>{c.kind}</Chip>
                    <span className="mono">{c.key}</span>
                  </span>
                }
                subtitle={`${c.domains.length} domains · ${c.rows.length} links · avg PBN likelihood ${c.avg}/100 · $${c.rows
                  .reduce((s, r) => s + (r.price ?? 0), 0)
                  .toLocaleString()} invested`}
                right={<VerdictChip verdict={c.avg >= 75 ? "toxic" : c.avg >= 50 ? "risky" : c.avg >= 25 ? "watch" : "clean"} score={c.avg} />}
              >
                <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
                  <div>
                    <div className="label mb-2">Member sources</div>
                    <ul className="space-y-1.5">
                      {c.rows.slice(0, 12).map((r) => (
                        <li key={r.id} className="flex items-center gap-3 rounded-md border border-[rgba(31,47,66,0.55)] bg-[rgba(10,16,23,0.5)] px-3 py-2">
                          <Link href={`/app/backlinks/${r.id}`} className="mono min-w-0 flex-1 truncate text-[0.76rem] text-fog hover:text-cyan">
                            {r.sourceDomain}
                            <span className="text-dim">{r.sourceUrl.replace(/^https?:\/\/[^/]+/, "") || "/"}</span>
                          </Link>
                          <span className="hidden max-w-[160px] truncate text-[0.7rem] text-mute sm:block">“{r.anchorText}”</span>
                          <Chip tone={r.rel === "dofollow" ? "amber" : "mint"}>{r.rel}</Chip>
                          <span className="w-16 shrink-0">
                            <Bar value={r.score} height={4} />
                          </span>
                          <span className="mono w-8 shrink-0 text-right text-[0.74rem]" style={{ color: `var(--color-${scoreTone(r.score)})` }}>{r.score}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-3">
                    <div className="panel-flat p-3">
                      <div className="label">Cluster composition</div>
                      <div className="mt-2">
                        <StackBar
                          segments={[
                            { value: exact, tone: "toxic", label: "exact anchors" },
                            { value: siteWide, tone: "ember", label: "site-wide" },
                            { value: Math.max(0, c.rows.length - exact - siteWide), tone: "mint", label: "other" },
                          ]}
                        />
                      </div>
                      <ul className="mt-2 space-y-1 text-[0.74rem] text-mute">
                        <li className="flex justify-between"><span>Exact-match anchors</span><span className="mono text-toxic">{exact}</span></li>
                        <li className="flex justify-between"><span>Site-wide placements</span><span className="mono text-ember">{siteWide}</span></li>
                        <li className="flex justify-between"><span>Distinct registrars</span><span className="mono">{new Set(c.rows.map((r) => r.registrar ?? "—")).size}</span></li>
                        <li className="flex justify-between"><span>CMS platforms</span><span className="mono">{new Set(c.rows.map((r) => r.cms ?? "—")).size}</span></li>
                        <li className="flex justify-between"><span>Unindexed sources</span><span className="mono text-toxic">{c.rows.filter((r) => r.indexed === false).length}</span></li>
                      </ul>
                    </div>
                    <div className="panel-flat p-3">
                      <div className="label mb-1.5">Shared domains</div>
                      <div className="mono flex flex-wrap gap-1">
                        {c.domains.slice(0, 14).map((d) => (
                          <span key={d} className="rounded border border-[rgba(139,124,255,0.28)] bg-[rgba(139,124,255,0.07)] px-1.5 py-0.5 text-[0.66rem] text-iris">{d}</span>
                        ))}
                      </div>
                    </div>
                    <p className="text-[0.74rem] leading-relaxed text-dim">
                      Review ownership, editorial relevance and independent evidence before taking action. Do not disavow solely because domains share hosting or a template.
                    </p>
                  </div>
                </div>
              </Panel>
            );
          })}

          <Panel title="Cluster exposure summary">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "IP /24 networks", data: byIp, tone: "toxic" },
                { label: "Template fingerprints", data: byTemplate, tone: "iris" },
                { label: "ASN / hosting", data: byAsn, tone: "ember" },
                { label: "Registrar batches", data: byRegistrar, tone: "amber" },
              ].map((g) => (
                <div key={g.label} className="panel-flat p-3">
                  <div className="flex items-center justify-between">
                    <span className="label">{g.label}</span>
                    <Icon name="network" className={`h-4 w-4 text-[color:var(--color-${g.tone})]`} />
                  </div>
                  <div className="mono mt-1 text-[1.4rem] font-semibold" style={{ color: `var(--color-${g.tone})` }}>{g.data.length}</div>
                  <div className="text-[0.72rem] text-dim">{fmt(g.data.reduce((s, c) => s + c.rows.length, 0))} links involved</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a className="btn text-[0.78rem]" href="/api/export?format=disavow">
                <Icon name="download" className="h-4 w-4 text-toxic" /> Download disavow file
              </a>
              <a className="btn text-[0.78rem]" href="/api/export?format=csv">
                <Icon name="download" className="h-4 w-4 text-cyan" /> CSV audit
              </a>
              <Link href="/app/reports" className="btn text-[0.78rem]">
                Full report
              </Link>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
