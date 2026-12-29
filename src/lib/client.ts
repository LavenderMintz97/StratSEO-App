import { assessEvidence } from "./assessment";
/* Client-safe types, mappers and the fetch wrapper shared by every page. */

import type { backlinks, mcpConnections, parasiteTargets, projects, scans } from "@/db/schema";
import type { Verdict } from "./scoring";

export type { Verdict };
export type ParasiteRow = typeof parasiteTargets.$inferSelect;
export type BacklinkRow = typeof backlinks.$inferSelect;
export type ScanRow = typeof scans.$inferSelect;
export type ConnRow = typeof mcpConnections.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;

export interface FactorView {
  key: string;
  label: string;
  impact: number;
  weight: number;
  points: number;
  detail: string;
  severity: "info" | "low" | "medium" | "high";
}

export interface LiveView {
  ranAt: string;
  finalUrl: string;
  ok: boolean;
  status: number | null;
  error?: string;
  redirectHops: number;
  responseMs: number;
  bytes: number;
  title: string | null;
  lang: string | null;
  metaDescription?: string | null;
  generator?: string | null;
  wordCount: number;
  h1Count: number;
  totalLinks: number;
  externalLinks: number;
  externalDomains?: string[];
  dofollowExternal: number;
  nofollowCount: number;
  sponsoredUgc: number;
  hiddenElements: number;
  spamHits: { term: string; count: number }[];
  clusterHits: string[];
  cmsGuess: string | null;
  hasCommentForm: boolean;
  suspiciousPaths: string[];
  flags: string[];
  liveScore: number;
  probeHits?: { term: string; count: number; inHref: boolean }[];
  robots?: { found: boolean; sitemap: string | null; blocksAdmin: boolean } | null;
}

export interface ParasiteView {
  id: number;
  projectId: number | null;
  name: string;
  url: string;
  rootDomain: string;
  category: string;
  status: string;
  verdict: Verdict;
  score: number;
  dr: number | null;
  ur: number | null;
  spamScore: number | null;
  trustFlow: number | null;
  citationFlow: number | null;
  referringDomains: number | null;
  monthlyTraffic: number | null;
  metricProvenance: Record<string, { source: string; scope: string; observedAt: string }> | null;
  trafficValue: number | null;
  ageYears: number | null;
  dofollowRatio: number | null;
  foreignTrafficPct: number | null;
  cms: string | null;
  guestPosts: boolean;
  commentsOpen: boolean;
  factors: FactorView[];
  recommendations: string[];
  manualFlags: string[];
  live: LiveView | null;
  notes: string | null;
  tags: string | null;
  source: string;
  lastScannedAt: string | null;
  createdAt: string;
}

export interface BacklinkView {
  id: number;
  projectId: number | null;
  sourceUrl: string;
  sourceDomain: string;
  targetUrl: string;
  targetDomain: string;
  anchorText: string;
  anchorType: string;
  placement: string;
  rel: string;
  dr: number | null;
  ur: number | null;
  ahrefsRank: number | null;
  spamScore: number | null;
  referringDomains: number | null;
  monthlyTraffic: number | null;
  metricProvenance: Record<string, { source: string; scope: string; observedAt: string }> | null;
  siteWide: boolean;
  indexed: boolean | null;
  seenCount: number | null;
  firstSeen: string | null;
  cms: string | null;
  registrar: string | null;
  ipBlock: string | null;
  asn: string | null;
  templateHash: string | null;
  price: number | null;
  score: number;
  verdict: Verdict;
  flags: string[];
  factors: FactorView[];
  recommendations: string[];
  live: LiveView | null;
  linkState: { found: boolean; inAnchorCount: number; context: string | null } | null;
  monitoring: { last: {checkedAt:string;found:boolean;rels:string[];anchors:string[];candidateDestinations:string[]}; previous: unknown; changes:string[] } | null;
  notes: string | null;
  status: string;
  source: string;
  lastCheckedAt: string | null;
  createdAt: string;
}

export interface ScanView {
  id: number;
  entityType: string;
  entityId: number;
  entityLabel: string;
  kind: string;
  score: number;
  verdict: Verdict;
  summary: string | null;
  createdAt: string;
}

export interface ConnView {
  id: number;
  name: string;
  vendor: string;
  transport: string;
  baseUrl: string;
  authToken: string | null;
  hasToken: boolean;
  enabled: boolean;
  lastStatus: string;
  lastError: string | null;
  toolCount: number;
  tools: { name: string; description?: string }[] | null;
  lastCheckedAt: string | null;
  createdAt: string;
}

export interface ProjectView {
  id: number;
  name: string;
  seedDomain: string | null;
  description: string | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ mappers */

const n = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const s = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const d = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : s(v));
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const obj = <T,>(v: unknown): T | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : null);

export const factorsOf = (v: unknown): FactorView[] =>
  arr<FactorView>(v).map((f) => ({
    key: f.key ?? "signal",
    label: f.label ?? "Signal",
    impact: n(f.impact) ?? 0,
    weight: n(f.weight) ?? 0,
    points: n(f.points) ?? 0,
    detail: f.detail ?? "",
    severity: f.severity ?? "low",
  }));

export function toParasite(r: ParasiteRow): ParasiteView {
  const assessment = assessEvidence(r.live);
  return {
    id: r.id,
    projectId: r.projectId,
    name: r.name,
    url: r.url,
    rootDomain: r.rootDomain,
    category: r.category,
    status: r.status,
    verdict: assessment.verdict,
    score: assessment.score,
    dr: n(r.dr),
    ur: n(r.ur),
    spamScore: n(r.spamScore),
    trustFlow: n(r.trustFlow),
    citationFlow: n(r.citationFlow),
    referringDomains: n(r.referringDomains),
    monthlyTraffic: n(r.monthlyTraffic),
    metricProvenance: obj(r.metricProvenance),
    trafficValue: n(r.trafficValue),
    ageYears: n(r.ageYears),
    dofollowRatio: n(r.dofollowRatio),
    foreignTrafficPct: n(r.foreignTrafficPct),
    cms: s(r.cms),
    guestPosts: Boolean(r.guestPosts),
    commentsOpen: Boolean(r.commentsOpen),
    factors: assessment.factors,
    recommendations: assessment.recommendations,
    manualFlags: arr<string>(r.manualFlags),
    live: obj<LiveView>(r.live),
    notes: s(r.notes),
    tags: s(r.tags),
    source: r.source,
    lastScannedAt: d(r.lastScannedAt),
    createdAt: d(r.createdAt) ?? "",
  };
}

export function toBacklink(r: BacklinkRow): BacklinkView {
  const metrics = obj<{ live?: LiveView; recommendations?: string[]; linkState?: BacklinkView["linkState"]; monitoring?: BacklinkView["monitoring"] }>(r.metrics) ?? {};
  const assessment = assessEvidence(metrics.live);
  return {
    id: r.id,
    projectId: r.projectId,
    sourceUrl: r.sourceUrl,
    sourceDomain: r.sourceDomain,
    targetUrl: r.targetUrl,
    targetDomain: r.targetDomain,
    anchorText: r.anchorText,
    anchorType: r.anchorType,
    placement: r.placement,
    rel: r.rel,
    dr: n(r.dr),
    ur: n(r.ur),
    ahrefsRank: n(r.ahrefsRank),
    spamScore: n(r.spamScore),
    referringDomains: n(r.referringDomains),
    monthlyTraffic: n(r.monthlyTraffic),
    metricProvenance: obj(r.metricProvenance),
    siteWide: Boolean(r.siteWide),
    indexed: r.indexed,
    seenCount: n(r.seenCount),
    firstSeen: r.firstSeen && /^\d+$/.test(r.firstSeen) ? new Date(Number(r.firstSeen)).toISOString().slice(0, 10) : s(r.firstSeen),
    cms: s(r.cms),
    registrar: s(r.registrar),
    ipBlock: s(r.ipBlock),
    asn: s(r.asn),
    templateHash: s(r.templateHash),
    price: n(r.price),
    score: assessment.score,
    verdict: assessment.verdict,
    flags: [],
    factors: assessment.factors,
    recommendations: assessment.recommendations,
    live: metrics.live ?? null,
    linkState: metrics.linkState ?? null,
    monitoring: metrics.monitoring ?? null,
    notes: s(r.notes),
    status: r.status,
    source: r.source,
    lastCheckedAt: d(r.lastCheckedAt),
    createdAt: d(r.createdAt) ?? "",
  };
}

export function toScan(r: ScanRow): ScanView {
  return {
    id: r.id,
    entityType: r.entityType,
    entityId: r.entityId,
    entityLabel: r.entityLabel,
    kind: r.kind,
    score: r.score,
    verdict: r.verdict as Verdict,
    summary: s(r.summary),
    createdAt: d(r.createdAt) ?? "",
  };
}

export function toConn(r: ConnRow): ConnView {
  return {
    id: r.id,
    name: r.name,
    vendor: r.vendor,
    transport: r.transport,
    baseUrl: r.baseUrl,
    authToken: r.authToken ? "••••••••" : null,
    hasToken: (r as { hasToken?: boolean }).hasToken ?? Boolean(r.authToken),
    enabled: r.enabled,
    lastStatus: r.lastStatus,
    lastError: s(r.lastError),
    toolCount: r.toolCount,
    tools: arr(r.tools as unknown),
    lastCheckedAt: d(r.lastCheckedAt),
    createdAt: d(r.createdAt) ?? "",
  };
}

export function toProject(r: ProjectRow): ProjectView {
  return { id: r.id, name: r.name, seedDomain: r.seedDomain, description: r.description, createdAt: d(r.createdAt) ?? "" };
}

/* --------------------------------------------------------------------- api */

export class ApiError extends Error {}

export async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  let payload: { ok?: boolean; data?: T; error?: string } | null = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok || !payload?.ok) throw new ApiError(payload?.error ?? `Request failed (${res.status})`);
  return payload.data as T;
}

/* ----------------------------------------------------------------- display */

export const VERDICTS: Record<Verdict, { label: string; tone: string; short: string }> = {
  unscored: { label: "Not enough evidence", tone: "mute", short: "NEW" },
  clean: { label: "Few observed signals", tone: "mint", short: "LOW" },
  watch: { label: "Watch", tone: "amber", short: "WATCH" },
  risky: { label: "More indicators", tone: "ember", short: "REVIEW" },
  toxic: { label: "More signals to review", tone: "toxic", short: "REVIEW" },
};

export const VERDICT_BLOBS: Record<Verdict, string> = {
  unscored: "No audit recorded yet — run a thorough crawl to populate the factor table.",
  clean: "Few observed signals. This is not a guarantee of editorial quality.",
  watch: "Some page indicators merit manual review in context.",
  risky: "Review the observed indicators in context; they do not predict deindexing.",
  toxic: "Review these page indicators and verify context and ownership manually.",
};

export const scoreTone = (score: number): string => (score <= 24 ? "mint" : score <= 49 ? "amber" : score <= 74 ? "ember" : "toxic");

export const fmt = (v: number | null | undefined, digits = 0): string =>
  v === null || v === undefined ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: digits });

export const ago = (iso: string | null): string => {
  if (!iso) return "never";
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.round(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return days < 30 ? `${days}d ago` : new Date(iso).toLocaleDateString();
};

export const CATEGORIES = [
  "website", "blog", "news", "magazine", "forum", "web2", "guestblog", "marketplace", "directory", "comments", "profile", "government", "edu", "pdf", "slideshare",
];
export const ANCHOR_TYPES = ["exact", "partial", "branded", "branded_exact", "naked", "generic", "image", "unknown"];
export const PLACEMENTS = ["content", "author_box", "bio", "sidebar", "widget", "comment", "profile", "footer", "popup", "unknown"];
export const LINK_STATUSES = ["candidate", "acquired", "live", "dropped", "rejected"];
export const TARGET_STATUSES = ["active", "paused", "archived"];
