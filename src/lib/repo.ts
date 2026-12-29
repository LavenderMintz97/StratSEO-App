import { assessEvidence } from "./assessment";
import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { backlinks, mcpConnections, parasiteTargets, projects, scans, users } from "@/db/schema";
import {
  type LiveScan,
  type ParasiteInputs,
  type PbnInputs,
  ipBlockOf,
  parasiteVerdict,
  rootDomain,
  runThoroughScan,
  scoreBacklink,
  scoreParasite,
} from "./scoring";

export type ParasiteRow = typeof parasiteTargets.$inferSelect;
export type BacklinkRow = typeof backlinks.$inferSelect;

/* ------------------------------------------------------------- helpers */

const str = (v: unknown, max = 400): string => (typeof v === "string" ? v.slice(0, max) : "");
const nullableStr = (v: unknown): string | null => {
  const s = str(v);
  return s ? s : null;
};
const numOrNull = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : null;
};
const boolOrNull = (v: unknown): boolean | null =>
  v === true || v === "true" || v === 1 || v === "1" ? true : v === false || v === "false" || v === 0 || v === "0" ? false : null;

export async function recordScan(input: {
  userId: number;
  entityType: "parasite" | "backlink";
  entityId: number;
  entityLabel: string;
  kind: "quick" | "thorough" | "ahrefs" | "rescore";
  score: number;
  verdict: string;
  summary: string;
  findings: unknown;
}) {
  await db.insert(scans).values({ ...input });
}

/* ------------------------------------------------------ parasite CRUD */

export function parasiteInputsFromRow(row: ParasiteRow, live: LiveScan | null): ParasiteInputs {
  return {
    category: row.category,
    dr: row.dr,
    ur: row.ur,
    spamScore: row.spamScore,
    trustFlow: row.trustFlow,
    citationFlow: row.citationFlow,
    referringDomains: row.referringDomains,
    monthlyTraffic: row.monthlyTraffic,
    trafficValue: row.trafficValue,
    ageYears: row.ageYears,
    dofollowRatio: row.dofollowRatio,
    foreignTrafficPct: row.foreignTrafficPct,
    cms: row.cms,
    guestPosts: row.guestPosts,
    commentsOpen: row.commentsOpen,
    live,
    manualFlags: Array.isArray(row.manualFlags) ? (row.manualFlags as string[]) : [],
  };
}

export function pbnInputsFromRow(row: BacklinkRow, cluster: PbnInputs["cluster"], live: LiveScan | null): PbnInputs {
  return {
    dr: row.dr,
    ur: row.ur,
    spamScore: row.spamScore,
    ahrefsRank: row.ahrefsRank,
    referringDomains: row.referringDomains,
    monthlyTraffic: row.monthlyTraffic,
    anchorType: row.anchorType,
    anchorText: row.anchorText,
    placement: row.placement,
    rel: row.rel,
    siteWide: row.siteWide,
    indexed: row.indexed,
    seenCount: row.seenCount,
    cms: row.cms,
    registrar: row.registrar,
    ipBlock: row.ipBlock,
    asn: row.asn,
    templateHash: row.templateHash,
    price: row.price,
    cluster,
    live,
  };
}

const PARASITE_FIELDS = {
  name: (v: unknown) => str(v, 160),
  url: (v: unknown) => str(v, 500),
  category: (v: unknown) => str(v, 40) || "blog",
  status: (v: unknown) => str(v, 24) || "active",
  dr: numOrNull,
  ur: numOrNull,
  spamScore: numOrNull,
  trustFlow: numOrNull,
  citationFlow: numOrNull,
  referringDomains: numOrNull,
  monthlyTraffic: numOrNull,
  trafficValue: numOrNull,
  ageYears: numOrNull,
  dofollowRatio: numOrNull,
  foreignTrafficPct: numOrNull,
  cms: nullableStr,
  guestPosts: boolOrNull,
  commentsOpen: boolOrNull,
  notes: (v: unknown) => str(v, 4000),
  tags: (v: unknown) => str(v, 300),
  manualFlags: (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x, 200)).filter(Boolean) : []),
  projectId: numOrNull,
};

export function buildParasitePatch(body: Record<string, unknown>, existing?: Partial<ParasiteRow>) {
  const patch: Record<string, unknown> = {};
  for (const [key, fn] of Object.entries(PARASITE_FIELDS)) {
    if (!(key in body)) continue;
    patch[key] = fn(body[key]);
  }
  const url = str(patch.url ?? existing?.url ?? "https://example.com");
  patch.url = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  patch.rootDomain = rootDomain(patch.url as string);
  patch.name = str(patch.name ?? existing?.name ?? patch.rootDomain, 160) || patch.rootDomain;
  if (patch.projectId === null) patch.projectId = null;
  if (typeof patch.projectId === "string") patch.projectId = Number(patch.projectId);
  return patch as Partial<typeof parasiteTargets.$inferInsert> & { rootDomain: string };
}

export async function rescoreParasite(id: number, userId: number, live?: LiveScan | null | undefined) {
  const rows = await db.select().from(parasiteTargets).where(and(eq(parasiteTargets.id, id), eq(parasiteTargets.userId, userId))).limit(1);
  const row = rows[0];
  if (!row) return null;
  const nextLive = live === undefined ? ((row.live as LiveScan | null) ?? null) : live;
  const result = scoreParasite(parasiteInputsFromRow(row, nextLive));
  const updated = await db
    .update(parasiteTargets)
    .set({
      score: result.score,
      verdict: result.verdict,
      factors: result.factors,
      recommendations: result.recommendations,
      live: nextLive ?? null,
      lastScannedAt: nextLive ? new Date() : row.lastScannedAt,
      updatedAt: new Date(),
    })
    .where(eq(parasiteTargets.id, id))
    .returning();
  await recordScan({
    userId,
    entityType: "parasite",
    entityId: id,
    entityLabel: row.rootDomain,
    kind: nextLive ? "thorough" : "rescore",
    score: result.score,
    verdict: result.verdict,
    summary: nextLive
      ? `Thorough audit of ${nextLive.finalUrl} — ${nextLive.flags.length || 0} on-page signals, ${nextLive.wordCount} words crawled.`
      : `Metric re-score from stored inputs (${result.factors.length} factors evaluated).`,
    findings: { factors: result.factors, recommendations: result.recommendations, live: nextLive ?? null },
  });
  return updated[0];
}

export async function listParasite(userId: number, opts: { q?: string; status?: string; verdict?: string; category?: string } = {}) {
  const conds: SQL[] = [eq(parasiteTargets.userId, userId)];
  if (opts.q) conds.push(or(ilike(parasiteTargets.rootDomain, `%${opts.q}%`), ilike(parasiteTargets.name, `%${opts.q}%`), ilike(parasiteTargets.notes, `%${opts.q}%`))!);
  if (opts.status && opts.status !== "all") conds.push(eq(parasiteTargets.status, opts.status));

  if (opts.category && opts.category !== "all") conds.push(eq(parasiteTargets.category, opts.category));
  const records = await db.select().from(parasiteTargets).where(and(...conds)).orderBy(asc(parasiteTargets.rootDomain));
  return records.map(r=>({...r,...assessEvidence(r.live)})).filter(r=>!opts.verdict||opts.verdict==='all'||r.verdict===opts.verdict).sort((a,b)=>b.score-a.score);
}

/* ------------------------------------------------------- backlink CRUD */

export async function networkClusters(userId: number) {
  const rows = await db.select().from(backlinks).where(eq(backlinks.userId, userId));
  const byIp = new Map<string, string[]>();
  const byRegistrar = new Map<string, string[]>();
  const byCms = new Map<string, string[]>();
  const byTemplate = new Map<string, string[]>();
  for (const r of rows) {
    const add = (map: Map<string, string[]>, key: string | null) => {
      if (!key) return;
      map.set(key, [...(map.get(key) ?? []), r.sourceDomain]);
    };
    add(byIp, r.ipBlock);
    add(byRegistrar, r.registrar);
    add(byCms, r.cms);
    add(byTemplate, r.templateHash);
  }
  return { rows, byIp, byRegistrar, byCms, byTemplate };
}

export function clusterFor(row: BacklinkRow, clusters: Awaited<ReturnType<typeof networkClusters>>) {
  const uniqSet = (map: Map<string, string[]>, key: string | null) => new Set(map.get(key ?? "") ?? []).size - 1;
  const sharedDomains = new Set(
    [...(clusters.byIp.get(row.ipBlock ?? "") ?? []), ...(clusters.byTemplate.get(row.templateHash ?? "") ?? [])],
  ).size;
  return {
    sameIp: Math.max(0, uniqSet(clusters.byIp, row.ipBlock)),
    sameRegistrar: Math.max(0, uniqSet(clusters.byRegistrar, row.registrar)),
    sameCms: Math.max(0, uniqSet(clusters.byCms, row.cms)),
    sameTemplate: Math.max(0, uniqSet(clusters.byTemplate, row.templateHash)),
    sharedDomainCount: Math.max(0, sharedDomains - 1),
  };
}

export function buildBacklinkPatch(body: Record<string, unknown>) {
  const patch: Record<string, unknown> = {};
  const map: Record<string, (v: unknown) => unknown> = {
    sourceUrl: (v: unknown) => {
      const s = str(v, 500);
      return /^https?:\/\//i.test(s) ? s : `https://${s}`;
    },
    targetUrl: (v: unknown) => {
      const s = str(v, 500) || "https://example.com";
      return /^https?:\/\//i.test(s) ? s : `https://${s}`;
    },
    anchorText: (v: unknown) => str(v, 300),
    anchorType: (v: unknown) => str(v, 32) || "unknown",
    placement: (v: unknown) => str(v, 32) || "unknown",
    rel: (v: unknown) => str(v, 32) || "dofollow",
    status: (v: unknown) => str(v, 24) || "candidate",
    cms: nullableStr,
    registrar: nullableStr,
    ip: nullableStr,
    asn: nullableStr,
    templateHash: nullableStr,
    notes: (v: unknown) => str(v, 4000),
    projectId: numOrNull,
    dr: numOrNull,
    ur: numOrNull,
    ahrefsRank: numOrNull,
    spamScore: numOrNull,
    referringDomains: numOrNull,
    monthlyTraffic: numOrNull,
    dofollowPages: numOrNull,
    firstSeen: (v: unknown) => {
      if (!v) return null;
      const raw = String(v);
      const millis = /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
      return Number.isFinite(millis) ? String(millis) : null;
    },
    seenCount: numOrNull,
    price: numOrNull,
    siteWide: boolOrNull,
    indexed: boolOrNull,
  };
  for (const [key, fn] of Object.entries(map)) {
    if (!(key in body)) continue;
    const value = fn(body[key]);
    if (key === "ip") patch.ipBlock = ipBlockOf(value as string | null);
    else patch[key] = value;
  }
  if (patch.sourceUrl) patch.sourceDomain = rootDomain(patch.sourceUrl as string);
  if (patch.targetUrl) patch.targetDomain = rootDomain(patch.targetUrl as string);
  if (typeof patch.projectId === "string") patch.projectId = Number(patch.projectId);
  return patch as Partial<typeof backlinks.$inferInsert>;
}

export async function rescoreBacklink(id: number, userId: number, live?: LiveScan | null | undefined) {
  const rows = await db.select().from(backlinks).where(and(eq(backlinks.id, id), eq(backlinks.userId, userId))).limit(1);
  const row = rows[0];
  if (!row) return null;
  const clusters = await networkClusters(userId);
  const nextLive = live === undefined ? ((row.metrics as { live?: LiveScan } | null)?.live ?? null) : live;
  const result = scoreBacklink(pbnInputsFromRow(row, clusterFor(row, clusters), nextLive));
  const updated = await db
    .update(backlinks)
    .set({
      score: result.score,
      verdict: result.verdict,
      factors: result.factors,
      flags: result.factors.filter((f) => f.severity === "high").map((f) => f.label),
      metrics: { ...(((row.metrics as Record<string, unknown>) ?? {}) as Record<string, unknown>), live: nextLive ?? null, recommendations: result.recommendations },
      lastCheckedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(backlinks.id, id))
    .returning();
  await recordScan({
    userId,
    entityType: "backlink",
    entityId: id,
    entityLabel: row.sourceDomain,
    kind: nextLive ? "thorough" : "rescore",
    score: result.score,
    verdict: result.verdict,
    summary: `Uncalibrated page review score ${result.score}/100 across ${result.factors.length} observations${
      clusters.byIp.get(row.ipBlock ?? "") ? ` · ${clusters.byIp.get(row.ipBlock ?? "")!.length} sources in same C-block` : ""
    }.`,
    findings: { factors: result.factors, recommendations: result.recommendations },
  });
  return updated[0];
}

export async function rescoreAllParasite(userId: number) {
  const rows = await db.select().from(parasiteTargets).where(eq(parasiteTargets.userId, userId));
  for (const row of rows) {
    const live = (row.live as LiveScan | null) ?? null;
    const result = scoreParasite(parasiteInputsFromRow(row, live));
    await db
      .update(parasiteTargets)
      .set({ score: result.score, verdict: result.verdict, factors: result.factors, recommendations: result.recommendations, updatedAt: new Date() })
      .where(eq(parasiteTargets.id, row.id));
  }
  return rows.length;
}

export async function rescoreAllBacklinks(userId: number) {
  const clusters = await networkClusters(userId);
  const rows = await db.select().from(backlinks).where(eq(backlinks.userId, userId));
  let updated = 0;
  for (const row of rows) {
    const live = ((row.metrics as { live?: LiveScan } | null)?.live ?? null) as LiveScan | null;
    const result = scoreBacklink(pbnInputsFromRow(row, clusterFor(row, clusters), live));
    await db
      .update(backlinks)
      .set({
        score: result.score,
        verdict: result.verdict,
        factors: result.factors,
        flags: result.factors.filter((f) => f.severity === "high").map((f) => f.label),
        metrics: { ...((row.metrics as Record<string, unknown>) ?? {}), recommendations: result.recommendations },
        updatedAt: new Date(),
      })
      .where(eq(backlinks.id, row.id));
    updated += 1;
  }
  return updated;
}

export async function listBacklinks(userId: number, opts: { q?: string; status?: string; verdict?: string; rel?: string } = {}) {
  const conds: SQL[] = [eq(backlinks.userId, userId)];
  if (opts.q) conds.push(or(ilike(backlinks.sourceDomain, `%${opts.q}%`), ilike(backlinks.anchorText, `%${opts.q}%`), ilike(backlinks.targetDomain, `%${opts.q}%`))!);
  if (opts.status && opts.status !== "all") conds.push(eq(backlinks.status, opts.status));

  if (opts.rel && opts.rel !== "all") conds.push(eq(backlinks.rel, opts.rel));
  const records = await db.select().from(backlinks).where(and(...conds)).orderBy(asc(backlinks.sourceDomain));
  return records.map(r=>({...r,...assessEvidence((r.metrics as {live?:unknown}|null)?.live)})).filter(r=>!opts.verdict||opts.verdict==='all'||r.verdict===opts.verdict).sort((a,b)=>b.score-a.score);
}

/* ------------------------------------------------------- mcp configs */

/** Never ship a raw token back to the browser. */
export function redactConnection<T extends { authToken: string | null }>(c: T) {
  return {
    ...c,
    authToken: c.authToken ? "••••••••" : null,
    headers: null,
    hasToken: Boolean(c.authToken),
  };
}

export async function activeConnection(userId: number) {
  const rows = await db
    .select()
    .from(mcpConnections)
    .where(and(eq(mcpConnections.userId, userId), eq(mcpConnections.enabled, true), eq(mcpConnections.vendor, "ahrefs_api")))
    .orderBy(desc(mcpConnections.id))
    .limit(1);
  return rows[0] ?? null;
}

/* ---------------------------------------------------------- deep scan */

export async function deepScanParasite(url: string) {
  const live = await runThoroughScan(url);
  return live;
}

/* ------------------------------------------------------------- seed */

const SEED_PARASITE: [string, string, string, number, number, number, number, number][] = [
  // domain, name, category, dr, spam, traffic, ageYears, guestPosts
  ["dailyhealthblog.info", "Daily Health Blog", "web2", 71, 24, 320, 1, 1],
  ["tech-news-portal.online", "Tech News Portal", "news", 64, 19, 1400, 2, 1],
  ["finance-digest.com", "Finance Digest", "blog", 78, 7, 42000, 9, 0],
  ["betting-tips-247.net", "Betting Tips 247", "forum", 42, 28, 90, 1, 1],
  ["openknowledge.org", "Open Knowledge", "guestblog", 55, 12, 8600, 6, 1],
  ["cryptosIGNALhub.me", "Crypto Signal Hub", "comments", 31, 22, 12, 1, 1],
  ["metroweekly.co.uk", "Metro Weekly", "magazine", 82, 4, 310000, 14, 0],
  ["sharepoint-slides.biz", "SharePoint Slides", "directory", 48, 26, 5, 1, 1],
  ["wellness-forum-uk.org", "Wellness Forum UK", "forum", 37, 21, 700, 3, 1],
  ["industrial-supply.jp", "Industrial Supply JP", "marketplace", 59, 15, 30, 5, 0],
];

const SEED_LINKS: [string, string, string, string, string, number, number, number, string, string][] = [
  // source, target, anchor, anchorType, placement, dr, spam, traffic, ip, registrar
  ["blog-seo-tools.xyz", "client-store.com", "best running shoes 2026", "exact", "content", 58, 21, 40, "198.51.100.24", "Namecheap"],
  ["article-farm-01.com", "client-store.com", "buy running shoes", "exact", "content", 44, 26, 6, "203.0.113.77", "Namecheap"],
  ["health-posts-77.net", "client-store.com", "cheap running shoes", "exact", "footer", 51, 24, 12, "203.0.113.77", "Namecheap"],
  ["gadgets-daily-99.info", "client-store.com", "running shoes", "exact", "sidebar", 47, 22, 8, "203.0.113.77", "Namecheap"],
  ["metroweekly.co.uk", "client-store.com", "client-store.com", "branded", "content", 82, 4, 310000, "198.18.4.10", "MarkMonitor"],
  ["finance-digest.com", "client-store.com", "Client Store review", "partial", "content", 78, 7, 42000, "198.18.9.44", "Gandi"],
  ["forum-wellness-uk.org", "client-store.com", "click here", "generic", "comment", 37, 21, 700, "45.12.88.4", "Porkbun"],
  ["sharepoint-slides.biz", "client-store.com", "best running shoes", "exact", "profile", 48, 26, 5, "45.12.88.4", "Porkbun"],
  ["web2-general-posts.com", "client-store.com", "sneaker shop online", "exact", "content", 39, 28, 3, "45.12.88.4", "Porkbun"],
  ["kitchen-gadgets-blog.net", "client-store.com", "running shoes", "exact", "widget", 61, 12, 2200, "162.24.9.2", "GoDaddy"],
  ["news-portal-online.io", "client-store.com", "pressure ul", "generic", "bio", 55, 18, 900, "162.24.9.2", "GoDaddy"],
  ["photography-tips.co", "client-store.com", "photography blog", "branded", "content", 49, 6, 9800, "162.24.9.8", "Cloudflare"],
  ["cryptosIGNALhub.me", "client-store.com", "crypto and shoes", "partial", "comment", 31, 22, 12, "185.220.101.3", "Namecheap"],
  ["industrial-supply.jp", "client-store.com", "工業用品", "naked", "footer", 59, 15, 30, "185.220.101.3", "GMO"],
  ["academic-edu-ref.jp", "client-store.com", "reference", "generic", "profile", 74, 2, 12000, "185.220.101.9", "GMO"],
  ["gossip-hub-247.com", "client-store.com", "best running shoes 2026", "exact", "popup", 33, 29, 2, "198.51.100.24", "Namecheap"],
  ["legal-digest.co", "client-store.com", "Client Store", "branded", "content", 72, 3, 51000, "198.18.7.1", "CSC Digital"],
  ["auto-repair-blog.info", "client-store.com", "buy now", "generic", "sidebar", 41, 23, 22, "198.51.100.24", "Namecheap"],
];

export async function seedWorkspace(userId: number) {
  const existing = await db.select({ id: projects.id }).from(projects).where(eq(projects.userId, userId)).limit(1);
  let projectId = existing[0]?.id ?? null;
  if (!projectId) {
    const created = await db
      .insert(projects)
      .values({
        userId,
        name: "Client Store — Parasite Outreach",
        seedDomain: "client-store.com",
        description: "Q1 acquisition audit: parasite-SEO candidate publishers plus the purchased PBN backlink set.",
      })
      .returning();
    projectId = created[0].id;
  }

  const clusters = await networkClusters(userId);
  let createdParasite = 0;
  for (const [domain, name, category, dr, spam, traffic, age, guest] of SEED_PARASITE) {
    const dup = await db
      .select({ id: parasiteTargets.id })
      .from(parasiteTargets)
      .where(and(eq(parasiteTargets.userId, userId), eq(parasiteTargets.rootDomain, domain.toLowerCase())))
      .limit(1);
    if (dup.length) continue;
    const values: Partial<typeof parasiteTargets.$inferInsert> = {
      userId,
      projectId,
      name,
      url: `https://${domain}`,
      rootDomain: domain.toLowerCase(),
      category,
      dr: String(dr),
      ur: String(Math.max(3, dr - 12)),
      spamScore: String(spam),
      monthlyTraffic: String(traffic),
      ageYears: String(age),
      referringDomains: String(Math.round(dr * 24 + traffic / 8)),
      trustFlow: String(Math.max(2, Math.round(dr * (spam > 18 ? 0.32 : 0.74)))),
      citationFlow: String(Math.max(4, Math.round(dr * 0.92))),
      dofollowRatio: String(spam > 18 ? 92 : 61),
      foreignTrafficPct: String(spam > 20 ? 74 : 22),
      cms: category === "forum" ? "vBulletin" : spam > 18 ? "WordPress" : "Contentful",
      guestPosts: guest === 1,
      commentsOpen: ["forum", "comments", "blog", "web2"].includes(category),
      source: "seed",
      manualFlags: [],
    };
    const res = scoreParasite(parasiteInputsFromRow(values as ParasiteRow, null));
    await db.insert(parasiteTargets).values({
      ...(values as typeof parasiteTargets.$inferInsert),
      verdict: res.verdict,
      score: res.score,
      factors: res.factors,
      recommendations: res.recommendations,
    });
    createdParasite += 1;
  }

  let createdLinks = 0;
  for (const [source, target, anchor, anchorType, placement, dr, spam, traffic, ip, registrar] of SEED_LINKS) {
    const dup = await db
      .select({ id: backlinks.id })
      .from(backlinks)
      .where(and(eq(backlinks.userId, userId), eq(backlinks.sourceUrl, `https://${source}/post/${Math.abs(hash(source)) % 900}`)))
      .limit(1);
    if (dup.length) continue;
    const values: Partial<BacklinkRow> = {
      userId,
      projectId,
      sourceUrl: `https://${source}/post/${Math.abs(hash(source)) % 900}`,
      sourceDomain: source.toLowerCase(),
      targetUrl: `https://${target}/collections/footwear`,
      targetDomain: target,
      anchorText: anchor,
      anchorType,
      placement,
      rel: placement === "comment" || placement === "profile" ? "ugc" : "dofollow",
      dr: String(dr),
      ur: String(Math.max(2, dr - 15)),
      spamScore: String(spam),
      referringDomains: String(Math.round(dr * 9 + 4)),
      monthlyTraffic: String(traffic),
      ahrefsRank: String(dr > 60 ? 400000 + hash(source) % 90000 : 5_000_000 + (hash(source) % 900000)),
      seenCount: String(spam > 18 ? 2 + (hash(source) % 4) : 10 + (hash(source) % 20)),
      siteWide: ["footer", "sidebar", "widget"].includes(placement),
      indexed: spam < 27,
      cms: spam > 18 ? "WordPress" : "Custom",
      registrar,
      ipBlock: ipBlockOf(ip),
      asn: ip.startsWith("203.0.113") ? "AS49877 PBN Hosting Ltd" : ip.startsWith("45.12.88") ? "AS202425 BulkHost" : ip.startsWith("198.51.100") ? "AS59371 CheapIP Inc" : "AS13335 CDN Edge",
      templateHash: spam > 18 ? (dr > 50 ? "tpl-a19" : "tpl-77b") : `tpl-${hash(source) % 900}`,
      price: String(spam > 20 ? 45 + (hash(source) % 60) : 350),
      status: spam > 24 ? "rejected" : placement === "content" ? "live" : "candidate",
      source: "seed",
    };
    const res = scoreBacklink(pbnInputsFromRow(values as BacklinkRow, clusterFor(values as BacklinkRow, clusters), null));
    await db.insert(backlinks).values({
      ...(values as typeof backlinks.$inferInsert),
      verdict: res.verdict,
      score: res.score,
      factors: res.factors,
      flags: res.factors.filter((f) => f.severity === "high").map((f) => f.label),
    });
    createdLinks += 1;
  }

  await rescoreAllBacklinks(userId);
  await rescoreAllParasite(userId);
  return { projectId, createdParasite, createdLinks };
}

function hash(s: string) {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
  return h;
}

/* -------------------------------------------------------- dashboard */

export async function dashboardStats(userId: number) {
  const [rawParasite, rawLinks, scanRows, conns, projRows] = await Promise.all([
    db.select().from(parasiteTargets).where(eq(parasiteTargets.userId, userId)),
    db.select().from(backlinks).where(eq(backlinks.userId, userId)),
    db.select().from(scans).where(eq(scans.userId, userId)).orderBy(desc(scans.createdAt)).limit(12),
    db.select().from(mcpConnections).where(and(eq(mcpConnections.userId, userId), eq(mcpConnections.vendor, "ahrefs_api"))).orderBy(desc(mcpConnections.id)),
    db.select().from(projects).where(eq(projects.userId, userId)).orderBy(asc(projects.createdAt)),
  ]);
  const parasite = rawParasite.map(p => ({...p,...assessEvidence(p.live)}));
  const links = rawLinks.map(l => ({...l,...assessEvidence((l.metrics as {live?:unknown}|null)?.live)}));
  const clusters = await networkClusters(userId);
  const ipClusters = Array.from(clusters.byIp.entries())
    .filter(([, v]) => new Set(v).size >= 2)
    .map(([k, v]) => ({ key: k, domains: Array.from(new Set(v)) }))
    .sort((a, b) => b.domains.length - a.domains.length);
  const templateClusters = Array.from(clusters.byTemplate.entries())
    .filter(([, v]) => new Set(v).size >= 2)
    .map(([k, v]) => ({ key: k, domains: Array.from(new Set(v)) }))
    .sort((a, b) => b.domains.length - a.domains.length);

  return {
    parasite,
    links,
    scanRows,
    conns,
    projRows,
    ipClusters,
    templateClusters,
    parasiteDist: tally(parasite.map((p) => p.verdict)),
    linkDist: tally(links.map((l) => l.verdict)),
    avgParasite: Math.round(parasite.filter(p => p.verdict !== "unscored").reduce((s, p) => s + p.score, 0) / Math.max(1, parasite.filter(p => p.verdict !== "unscored").length)),
    avgLink: Math.round(links.filter(l => l.verdict !== "unscored").reduce((s, l) => s + l.score, 0) / Math.max(1, links.filter(l => l.verdict !== "unscored").length)),
    toxicValueAtRisk: links.filter((l) => l.score >= 60).reduce((s, l) => s + (Number(l.price) || 0), 0),
  };
}

function tally(rows: string[]) {
  const out: Record<string, number> = { clean: 0, watch: 0, risky: 0, toxic: 0, unscored: 0 };
  for (const r of rows) out[r] = (out[r] ?? 0) + 1;
  return out;
}

export async function userByEmail(email: string) {
  const rows = await db.select().from(users).where(sql`lower(${users.email}) = lower(${email})`).limit(1);
  return rows[0] ?? null;
}

export const orderClauses = { desc, asc, eq };
