import Link from "next/link";
import { type BacklinkView, fmt, type ParasiteView, VERDICTS } from "@/lib/client";
import { scoreTone } from "@/lib/client";
import { Bar, Chip, Icon, ScoreBadge, VerdictChip } from "./ui";
import { DeleteAction, ScanAction, SyncAction } from "./actions";

const Th = ({ children, className = "" }: { children?: React.ReactNode; className?: string }) => (
  <th className={`label whitespace-nowrap px-3 py-2 text-left font-medium ${className}`}>{children}</th>
);
const Td = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <td className={`px-3 py-2.5 align-middle text-[0.8rem] text-fog ${className}`}>{children}</td>
);

export function ParasiteTable({ rows }: { rows: ParasiteView[] }) {
  return (
    <div className="scroll-x">
      <table className="w-full min-w-[980px] border-collapse">
        <thead>
          <tr className="border-b border-[color:var(--color-line)] bg-[rgba(12,19,27,0.7)]">
            <Th>Risk</Th>
            <Th>Publisher</Th>
            <Th>Class</Th>
            <Th>DR</Th>
            <Th>Spam</Th>
            <Th>Traffic</Th>
            <Th>Authority / demand</Th>
            <Th>Deep crawl</Th>
            <Th>Verdict</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const demand = r.dr && r.monthlyTraffic !== null ? r.monthlyTraffic / Math.max(1, r.dr) : null;
            return (
              <tr key={r.id} className="table-row">
                <Td>
                  <Link href={`/app/parasite/${r.id}`} className="block">
                    <ScoreBadge score={r.score} />
                  </Link>
                </Td>
                <Td>
                  <Link href={`/app/parasite/${r.id}`} className="block">
                    <div className="text-[0.84rem] font-medium text-fog hover:text-cyan">{r.name}</div>
                    <div className="mono text-[0.7rem] text-dim">{r.rootDomain}</div>
                  </Link>
                  {r.manualFlags.length > 0 && <div className="mono mt-1 text-[0.65rem] text-toxic">{r.manualFlags.length} manual flags</div>}
                </Td>
                <Td>
                  <Chip tone="mute">{r.category}</Chip>
                </Td>
                <Td><span className="mono">{fmt(r.dr)}</span></Td>
                <Td>
                  <span className="mono" style={{ color: (r.spamScore ?? 0) >= 18 ? "var(--color-toxic)" : (r.spamScore ?? 0) >= 10 ? "var(--color-amber)" : undefined }}>
                    {fmt(r.spamScore)}
                  </span>
                </Td>
                <Td><span className="mono">{fmt(r.monthlyTraffic)}</span></Td>
                <Td>
                  <div className="w-[110px]">
                    <Bar value={demand === null ? 50 : Math.min(100, 100 - Math.min(100, demand * 6))} tone={demand !== null && demand < 2 ? "toxic" : "mint"} height={4} />
                    <div className="mono mt-1 text-[0.66rem] text-dim">{demand === null ? "no data" : `${demand.toFixed(1)} visits/DR`}</div>
                  </div>
                </Td>
                <Td>
                  {r.live ? (
                    <span className="mono text-[0.7rem]" style={{ color: `var(--color-${scoreTone(r.live.liveScore)})` }}>
                      {r.live.ok ? `crawl ${r.live.liveScore}/100 · ${r.live.flags.length} sig` : "unreachable"}
                    </span>
                  ) : (
                    <span className="mono text-[0.7rem] text-dim">pending</span>
                  )}
                </Td>
                <Td>
                  <VerdictChip verdict={r.verdict} score={r.score} />
                </Td>
                <Td>
                  <div className="flex items-center justify-end gap-1.5">
                    <SyncAction kind="parasite" id={r.id} small />
                    <ScanAction kind="parasite" id={r.id} small label="Crawl" />
                    <Link href={`/app/parasite/${r.id}`} className="btn !py-1.5 !px-2" aria-label="Open">
                      <Icon name="eye" className="h-3.5 w-3.5 text-cyan" />
                    </Link>
                    <DeleteAction kind="parasite" id={r.id} backTo="/app/parasite" label="" />
                  </div>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function BacklinkTable({ rows }: { rows: BacklinkView[] }) {
  return (
    <div className="scroll-x">
      <table className="w-full min-w-[1040px] border-collapse">
        <thead>
          <tr className="border-b border-[color:var(--color-line)] bg-[rgba(12,19,27,0.7)]">
            <Th>PBN</Th>
            <Th>Source → target</Th>
            <Th>Anchor</Th>
            <Th>Placement</Th>
            <Th>Rel</Th>
            <Th>DR</Th>
            <Th>Spam</Th>
            <Th>Cluster</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="table-row">
              <Td>
                <Link href={`/app/backlinks/${r.id}`}>
                  <ScoreBadge score={r.score} />
                </Link>
              </Td>
              <Td>
                <Link href={`/app/backlinks/${r.id}`} className="block">
                  <div className="mono text-[0.78rem] text-fog hover:text-cyan">{r.sourceDomain}</div>
                  <div className="mono truncate text-[0.68rem] text-dim" style={{ maxWidth: 220 }}>
                    → {r.targetDomain}
                  </div>
                </Link>
              </Td>
              <Td>
                <div className="max-w-[180px] truncate text-[0.78rem]" title={r.anchorText}>
                  “{r.anchorText || "—"}”
                </div>
                <Chip tone={r.anchorType === "exact" ? "toxic" : r.anchorType === "generic" ? "amber" : "mint"}>{r.anchorType}</Chip>
              </Td>
              <Td>
                <span className="text-[0.76rem]">{r.placement.replace(/_/g, " ")}</span>
                {r.siteWide && <div className="mono text-[0.64rem] text-ember">site-wide</div>}
              </Td>
              <Td>
                <Chip tone={r.rel === "dofollow" ? "amber" : "mint"}>{r.rel}</Chip>
              </Td>
              <Td><span className="mono">{fmt(r.dr)}</span></Td>
              <Td>
                <span className="mono" style={{ color: (r.spamScore ?? 0) >= 18 ? "var(--color-toxic)" : undefined }}>{fmt(r.spamScore)}</span>
              </Td>
              <Td>
                <div className="mono text-[0.68rem] text-dim">{r.ipBlock ?? "no ip"}</div>
                <div className="mono text-[0.66rem]" style={{ color: r.templateHash ? "var(--color-iris)" : undefined }}>{r.templateHash ?? ""}</div>
              </Td>
              <Td>
                <div className="flex flex-col items-start gap-1">
                  <VerdictChip verdict={r.verdict} />
                  <span className="label !normal-case">{r.status}</span>
                </div>
              </Td>
              <Td>
                <div className="flex items-center justify-end gap-1.5">
                  <SyncAction kind="backlink" id={r.id} small />
                  <ScanAction kind="backlinks" id={r.id} small label="Check" />
                  <Link href={`/app/backlinks/${r.id}`} className="btn !py-1.5 !px-2" aria-label="Open">
                    <Icon name="eye" className="h-3.5 w-3.5 text-cyan" />
                  </Link>
                  <DeleteAction kind="backlinks" id={r.id} backTo="/app/backlinks" label="" />
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function verdictLabel(v: string) {
  return VERDICTS[v as keyof typeof VERDICTS]?.label ?? v;
}
