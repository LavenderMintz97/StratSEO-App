import type { ReactNode } from "react";
import type { FactorView, Verdict } from "@/lib/client";
import { scoreTone, VERDICTS } from "@/lib/client";

/* ---------------------------------------------------------------- icons */

const paths: Record<string, ReactNode> = {
  shield: <path d="M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-3z" />,
  radar: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 12l6-4M12 12l-3 6" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  link: (
    <>
      <path d="M9 15l6-6" />
      <path d="M10.5 6.5l1.7-1.7a3.5 3.5 0 015 5L15.5 11.5" />
      <path d="M13.5 17.5l-1.7 1.7a3.5 3.5 0 01-5-5L8.5 12.5" />
    </>
  ),
  network: (
    <>
      <circle cx="5" cy="6" r="2" />
      <circle cx="19" cy="6" r="2" />
      <circle cx="12" cy="18" r="2" />
      <path d="M7 6h10M6 8l5 8M18 8l-5 8" />
    </>
  ),
  plug: (
    <>
      <path d="M9 3v6M15 3v6" />
      <path d="M6 9h12v3a6 6 0 01-12 0V9z" />
      <path d="M12 18v3" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v10" />
      <path d="M8 11l4 4 4-4" />
      <path d="M5 19h14" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M10 4h4" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 10-3 6.2" />
      <path d="M20 4v6h-6" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M16 16l4 4" />
    </>
  ),
  check: <path d="M5 13l4 4 10-10" />,
  alert: (
    <>
      <path d="M12 4l9 16H3l9-16z" />
      <path d="M12 10v5M12 18h.01" />
    </>
  ),
  cog: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />
    </>
  ),
  bolt: <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />,
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  out: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M18 13v7H4V6h7" />
    </>
  ),
  layers: (
    <>
      <path d="M12 3l9 5-9 5-9-5 9-5z" />
      <path d="M3 13l9 5 9-5" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </>
  ),
};

export function Icon({ name, className = "w-4 h-4" }: { name: keyof typeof paths | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {paths[name] ?? paths.shield}
    </svg>
  );
}

/* -------------------------------------------------------------- primitives */

export function Panel({
  title,
  subtitle,
  right,
  children,
  className = "",
  bodyClass = "p-4 sm:p-5",
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || right) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--color-line)] px-4 py-3 sm:px-5">
          <div>
            {title && <h2 className="font-[family-name:var(--font-display)] text-[0.95rem] font-semibold tracking-tight text-fog">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[0.78rem] leading-relaxed text-mute">{subtitle}</p>}
          </div>
          {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function Chip({ tone = "mute", children, icon }: { tone?: string; children: ReactNode; icon?: string }) {
  return (
    <span className={`chip tone-${tone}`}>
      {icon && <Icon name={icon} className="h-3 w-3" />}
      {children}
    </span>
  );
}

export function VerdictChip({ verdict, score }: { verdict: Verdict; score?: number }) {
  const meta = VERDICTS[verdict] ?? VERDICTS.unscored;
  return (
    <span className={`chip tone-${meta.tone}`}>
      <span className={`live-dot bg-current ${verdict === "toxic" ? "" : "opacity-70"}`} style={{ animationDuration: verdict === "toxic" ? "1.2s" : "3s" }} />
      {meta.label}
      {typeof score === "number" && verdict !== "unscored" ? ` · ${score}` : ""}
    </span>
  );
}

export function ScoreRing({ score, size = 68, stroke = 6, caption }: { score: number; size?: number; stroke?: number; caption?: string }) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  return <div className="flex flex-col items-center gap-2"><div className="relative" style={{ width: size, height: size }}><svg width={size} height={size} className="-rotate-90" viewBox={`0 0 ${size} ${size}`}><circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(120,140,160,.16)" strokeWidth={stroke}/><circle cx={size/2} cy={size/2} r={r} fill="none" stroke={`var(--color-${scoreTone(score)})`} strokeWidth={stroke} strokeDasharray={circumference} strokeDashoffset={circumference * (1-score/100)} strokeLinecap="round"/></svg><span className="absolute inset-0 flex items-center justify-center mono font-semibold" style={{ fontSize: size * .26 }}>{score}</span></div>{caption && <span className="label">{caption}</span>}</div>;
}

export function ScoreBadge({ score, size = 40 }: { score: number; size?: number }) {
  const tone = scoreTone(score);
  return (
    <div
      className="mono grid place-items-center rounded-lg font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        color: `var(--color-${tone})`,
        background: `color-mix(in srgb, var(--color-${tone}) 14%, transparent)`,
        border: `1px solid color-mix(in srgb, var(--color-${tone}) 45%, transparent)`,
      }}
    >
      {score}
    </div>
  );
}

export function Bar({ value, tone, height = 5 }: { value: number; tone?: string; height?: number }) {
  const t = tone ?? scoreTone(value);
  return (
    <div className="w-full overflow-hidden rounded-full bg-[rgba(120,140,160,0.14)]" style={{ height }}>
      <div
        style={{ width: `${Math.max(2, Math.min(100, value))}%`, background: `linear-gradient(90deg, color-mix(in srgb, var(--color-${t}) 55%, transparent), var(--color-${t}))` }}
        className="h-full rounded-full"
      />
    </div>
  );
}

export function StackBar({ segments, height = 10 }: { segments: { value: number; tone: string; label: string }[]; height?: number }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <div className="flex w-full overflow-hidden rounded-md border border-[color:var(--color-line)]" style={{ height }}>
      {segments.map((s, i) => (
        <div
          key={i}
          title={`${s.label}: ${s.value}`}
          style={{ width: `${(s.value / total) * 100}%`, background: `var(--color-${s.tone})`, opacity: s.value ? 0.85 : 0 }}
        />
      ))}
    </div>
  );
}

export function Metric({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="panel-flat px-3 py-2.5">
      <div className="label">{label}</div>
      <div className={`mono mt-1 text-[1.15rem] font-semibold ${tone ? `text-[color:var(--color-${tone})]` : "text-fog"}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[0.72rem] text-dim">{sub}</div>}
    </div>
  );
}

export function FactorList({ factors, compact = false }: { factors: FactorView[]; compact?: boolean }) {
  if (!factors.length)
    return <p className="text-[0.8rem] text-mute">No signals recorded yet — run a thorough audit to populate the factor table.</p>;
  return (
    <ul className="divide-y divide-[rgba(31,47,66,0.55)]">
      {factors.map((f) => (
        <li key={f.key + f.label} className="py-2.5 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[0.83rem] font-medium text-fog">{f.label}</span>
                <Chip tone={f.severity === "high" ? "toxic" : f.severity === "medium" ? "amber" : f.severity === "low" ? "mint" : "mute"}>{f.severity}</Chip>
                <span className="mono text-[0.68rem] text-dim">w{f.weight}</span>
              </div>
              {!compact && <p className="mt-1 text-[0.76rem] leading-relaxed text-mute">{f.detail}</p>}
            </div>
            <div className="w-24 shrink-0 text-right">
              <div className="mono text-[0.8rem]" style={{ color: `var(--color-${scoreTone(f.impact)})` }}>
                +{f.points}
              </div>
              <div className="mt-1">
                <Bar value={f.impact} height={4} />
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function EmptyState({ icon = "radar", title, body, action }: { icon?: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-xl border border-[color:var(--color-line)] bg-[rgba(79,227,176,0.06)] text-mint">
        <Icon name={icon} className="h-6 w-6" />
      </div>
      <h3 className="font-[family-name:var(--font-display)] text-[0.95rem] font-semibold text-fog">{title}</h3>
      <p className="max-w-md text-[0.8rem] leading-relaxed text-mute">{body}</p>
      {action}
    </div>
  );
}

export function KV({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[rgba(31,47,66,0.5)] py-1.5 last:border-0">
      <span className="text-[0.76rem] text-mute">{k}</span>
      <span className="mono text-[0.78rem] text-fog">{v}</span>
    </div>
  );
}
