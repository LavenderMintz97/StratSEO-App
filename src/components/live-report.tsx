import type { LiveView } from "@/lib/client";
import { fmt, scoreTone } from "@/lib/client";
import { Bar, Chip, KV, Panel, ScoreBadge } from "./ui";

export function LiveCrawlReport({ live, url }: { live: LiveView | null; url: string }) {
  if (!live)
    return (
      <Panel title="Thorough audit evidence" subtitle="No deep crawl recorded">
        <p className="text-[0.8rem] leading-relaxed text-mute">
          Run a thorough audit against <span className="mono text-cyan">{url}</span> to collect on-page injection evidence: hidden DOM blocks, money-term
          density, dofollow outbound ratios, contributor-farm language and spam-shaped paths.
        </p>
      </Panel>
    );

  const tone = scoreTone(live.liveScore);
  return (
    <Panel
      title="Thorough audit evidence"
      subtitle={
        live.ok
          ? `${live.status} · ${fmt(live.bytes)} bytes · ${live.responseMs}ms · ${live.redirectHops} redirect hop(s) · crawled ${new Date(live.ranAt).toLocaleString()}`
          : `Crawl failed — ${live.error ?? `HTTP ${live.status ?? "n/a"}`}`
      }
      right={<Chip tone={live.ok ? "cyan" : "toxic"}>{live.ok ? "page crawled" : "unreachable"}</Chip>}
    >
      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <ScoreBadge score={live.liveScore} size={54} />
            <div>
              <div className="label">crawl score</div>
              <div className="mono text-[0.76rem]" style={{ color: `var(--color-${tone})` }}>
                on-page injection risk
              </div>
            </div>
          </div>
          <Bar value={live.liveScore} />
          <div className="panel-flat px-3 py-2">
            <KV k="Final URL" v={<span className="break-all text-[0.66rem]">{live.finalUrl}</span>} />
            <KV k="Words" v={fmt(live.wordCount)} />
            <KV k="H1 tags" v={live.h1Count} />
            <KV k="Anchors" v={fmt(live.totalLinks)} />
            <KV k="External hosts" v={fmt(live.externalLinks)} />
            <KV k="Dofollow out" v={fmt(live.dofollowExternal)} />
            <KV k="Nofollow / ugc" v={fmt(live.nofollowCount)} />
            <KV k="Sponsored tagged" v={fmt(live.sponsoredUgc)} />
            <KV k="Hidden nodes" v={fmt(live.hiddenElements)} />
            <KV k="CMS guess" v={live.cmsGuess ?? "—"} />
            <KV k="Generator" v={live.generator ?? "—"} />
            <KV k="Comment form" v={live.hasCommentForm ? "open" : "none"} />
            <KV k="robots.txt" v={live.robots?.found ? (live.robots.sitemap ? "sitemap declared" : "present") : "missing"} />
          </div>
          {live.title && (
            <div className="panel-flat px-3 py-2 text-[0.72rem] text-mute">
              <div className="label">title</div>
              <div className="mt-1 leading-snug text-fog">{live.title}</div>
              {live.lang && <div className="mono mt-1 text-[0.66rem] text-dim">html lang={live.lang}</div>}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <div className="label mb-2">Detected signals ({live.flags.length})</div>
            {live.flags.length ? (
              <ul className="space-y-1.5">
                {live.flags.map((f, i) => (
                  <li key={i} className="flex items-start gap-2 rounded-md border border-[rgba(31,47,66,0.6)] bg-[rgba(10,16,23,0.6)] px-3 py-2 text-[0.78rem] leading-relaxed text-fog">
                    <span className="mono mt-0.5 text-[0.66rem] text-amber">#{i + 1}</span>
                    {f}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.78rem] text-mint">No injection, cloaking or stuffing signatures detected on the crawled document.</p>
            )}
          </div>

          {live.spamHits.length > 0 && (
            <div>
              <div className="label mb-2">Money-term lexicon hits</div>
              <div className="flex flex-wrap gap-1.5">
                {live.spamHits.map((h) => (
                  <span key={h.term} className="mono rounded border border-[rgba(255,77,126,0.3)] bg-[rgba(255,77,126,0.07)] px-2 py-1 text-[0.68rem] text-toxic">
                    {h.term} ×{h.count}
                  </span>
                ))}
              </div>
            </div>
          )}

          {live.clusterHits.length > 0 && (
            <div>
              <div className="label mb-2">Contributor-farm language</div>
              <div className="flex flex-wrap gap-1.5">
                {live.clusterHits.map((h) => (
                  <Chip key={h} tone="ember">{h}</Chip>
                ))}
              </div>
            </div>
          )}

          {live.suspiciousPaths.length > 0 && (
            <div>
              <div className="label mb-2">Spam-shaped paths in the link graph</div>
              <ul className="mono space-y-1 text-[0.68rem] text-dim">
                {live.suspiciousPaths.slice(0, 10).map((p) => (
                  <li key={p} className="truncate">{p}</li>
                ))}
              </ul>
            </div>
          )}

          {live.probeHits && live.probeHits.length > 0 && (
            <div>
              <div className="label mb-2">Anchor / target probe</div>
              <ul className="space-y-1">
                {live.probeHits.map((p) => (
                  <li key={p.term} className="flex items-center justify-between gap-3 text-[0.76rem]">
                    <span className="truncate text-fog">“{p.term}”</span>
                    <span className="mono shrink-0" style={{ color: p.count ? "var(--color-mint)" : "var(--color-toxic)" }}>
                      {p.count} occurrence(s) {p.inHref ? "· in href" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(live.externalDomains?.length ?? 0) > 0 && (
            <div>
              <div className="label mb-2">Outbound host sample</div>
              <div className="mono flex flex-wrap gap-1 text-[0.66rem] text-mute">
                {(live.externalDomains ?? []).slice(0, 18).map((d) => (
                  <span key={d} className="rounded border border-[color:var(--color-line)] px-1.5 py-0.5">{d}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
