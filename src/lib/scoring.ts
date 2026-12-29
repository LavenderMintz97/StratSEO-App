import { assessEvidence } from "./assessment";
/* ---------------------------------------------------------------------------
 * Parasite & PBN scoring engine
 * Deterministic, explainable heuristics used by both the API and the UI.
 * ------------------------------------------------------------------------- */

export type Verdict = "unscored" | "clean" | "watch" | "risky" | "toxic";

export type Factor = {
  key: string;
  label: string;
  impact: number; // 0..100 contribution before weighting
  weight: number; // relative weight
  points: number; // weighted points added to score
  detail: string;
  severity: "info" | "low" | "medium" | "high";
};

export type ScoreResult = {
  score: number;
  verdict: Verdict;
  factors: Factor[];
  recommendations: string[];
};

export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

export const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export function parasiteVerdict(score: number): Verdict {
  if (score <= 24) return "clean";
  if (score <= 49) return "watch";
  if (score <= 74) return "risky";
  return "toxic";
}

export const VERDICT_META: Record<Verdict, { label: string; tone: string; blurb: string }> = {
  unscored: { label: "Unscored", tone: "mute", blurb: "No audit has been run on this entity yet." },
  clean: { label: "Few observed signals", tone: "mint", blurb: "Limited page evidence does not establish editorial quality." },
  watch: { label: "Watch list", tone: "amber", blurb: "Some observed indicators merit manual review." },
  risky: { label: "More indicators", tone: "ember", blurb: "Review observed evidence in context; this is not a prediction." },
  toxic: { label: "More signals to review", tone: "toxic", blurb: "Review the evidence; this is not proof of a PBN." },
};

/* ----------------------------------------------------- spam term lexicons */

export const MONEY_ANCHOR_TERMS = [
  "casino", "slot", "slots", "poker", "betting", "booster", "viagra", "cialis", "pharma",
  "loan", "loans", "payday", "credit card", "insurance", "forex", "crypto buy", "buy now",
  "order ", "cheap ", "best price", "discount code", "porn", "xxx", "escort", "sugar daddy",
  "cbd oil", "weight loss", "generic ", "replica", "counterfeit", "sunglasses", "watch review",
  "seo services", "link building service", "buy backlinks", "pbn",
];

export const CLUSTER_TERMS = [
  "submit article", "write for us", "guest post", "guest author", "become a contributor",
  "paid post", "sponsored post welcome", "accepting guest", "advertise with us",
];

/* ------------------------------------------------------------- live scan */

export type LiveScan = {
  ranAt: string;
  requestedUrl: string;
  finalUrl: string;
  ok: boolean;
  status: number | null;
  error?: string;
  redirectHops: number;
  responseMs: number;
  bytes: number;
  title: string | null;
  metaDescription: string | null;
  lang: string | null;
  wordCount: number;
  h1Count: number;
  totalLinks: number;
  externalLinks: number;
  externalDomains: string[];
  dofollowExternal: number;
  nofollowCount: number;
  sponsoredUgc: number;
  hiddenElements: number;
  spamHits: { term: string; count: number }[];
  clusterHits: string[];
  generator: string | null;
  cmsGuess: string | null;
  hasCommentForm: boolean;
  robots: { found: boolean; sitemap: string | null; blocksAdmin: boolean } | null;
  probeHits?: { term: string; count: number; inHref: boolean }[];
  suspiciousPaths: string[];
  flags: string[];
  liveScore: number;
  evidence?: { id: string; title: string; status: "pass" | "review" | "info"; detail: string; points: number }[];
};

const stripTags = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  if (!m) return null;
  return (m[2] ?? m[3] ?? m[4] ?? "").trim();
};

const uniq = (arr: string[]) => Array.from(new Set(arr));

const hostOf = (href: string, base: string): string | null => {
  try {
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
};

export function analyzeHtml(html: string, baseUrl: string): Omit<
  LiveScan,
  "ranAt" | "requestedUrl" | "finalUrl" | "ok" | "status" | "redirectHops" | "responseMs" | "bytes" | "robots"
> {
  const bodyText = stripTags(html);
  const lower = html.toLowerCase();

  const anchors = Array.from(html.matchAll(/<a\b[^>]*>/gi)).map((m) => m[0]);
  const hrefs: string[] = [];
  let nofollowCount = 0;
  let sponsoredUgc = 0;
  let dofollowExternal = 0;
  const extHosts: string[] = [];
  const baseHost = hostOf(baseUrl, baseUrl) ?? baseUrl;

  for (const tag of anchors) {
    const href = attr(tag, "href");
    if (!href || href.startsWith("#") || /^javascript:/i.test(href)) continue;
    hrefs.push(href);
    const host = hostOf(href, baseUrl);
    const rel = (attr(tag, "rel") ?? "").toLowerCase();
    if (host && host !== baseHost && !host.endsWith("." + baseHost)) {
      extHosts.push(host);
      if (/(^|\s)(nofollow|sponsored|ugc)(\s|$)/.test(rel)) nofollowCount += 1;
      else dofollowExternal += 1;
      if (/(^|\s)(sponsored|ugc)(\s|$)/.test(rel)) sponsoredUgc += 1;
    }
  }

  const hiddenElements =
    (html.match(/display\s*:\s*none/gi) || []).length +
    (html.match(/visibility\s*:\s*hidden/gi) || []).length +
    (html.match(/font-size\s*:\s*0(px)?/gi) || []).length +
    (html.match(/text-indent\s*:\s*-\d+/gi) || []).length +
    (html.match(/class\s*=\s*["'][^"']*\b(hidden|sr-only-off|visually-invisible)\b[^"']*["']/gi) || []).length;

  const spamHitsRaw: { term: string; count: number }[] = [];
  for (const term of MONEY_ANCHOR_TERMS) {
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const count = (bodyText.match(re) || []).length;
    if (count > 0) spamHitsRaw.push({ term: term.trim(), count });
  }
  const spamHits = spamHitsRaw.sort((a, b) => b.count - a.count).slice(0, 12);
  const spamTotal = spamHitsRaw.reduce((s, h) => s + h.count, 0);

  const clusterHits = CLUSTER_TERMS.filter((t) => lower.includes(t));

  const genMatch = /<meta[^>]+name=["']generator["'][^>]*>/i.exec(html);
  const generator = genMatch ? attr(genMatch[0], "content") : null;

  let cmsGuess: string | null = null;
  if (lower.includes("wp-content") || lower.includes("wp-includes")) cmsGuess = "WordPress";
  else if (lower.includes("sites/drupal") || lower.includes("drupal.settings")) cmsGuess = "Drupal";
  else if (lower.includes("typo3") || lower.includes("typo3conf")) cmsGuess = "TYPO3";
  else if (lower.includes("wix.com/_partials") || lower.includes("wixstatic")) cmsGuess = "Wix";
  else if (lower.includes("cdn.shopify")) cmsGuess = "Shopify";
  else if (lower.includes("squarespace")) cmsGuess = "Squarespace";
  else if (lower.includes("joomla") || lower.includes("/components/com_")) cmsGuess = "Joomla";
  else if (lower.includes("medium.com/meezy") || lower.includes("static.medium")) cmsGuess = "Medium";

  const hasCommentForm =
    /<form[^>]+(comment|respond)/i.test(html) || lower.includes("leave a comment") || lower.includes("post a comment") || lower.includes("add comment");

  const suspiciousPaths = uniq(
    hrefs
      .filter((h) => /(\/(slot|casino|bet|viagra|pill|cbd|loan|forex|buy-|review-)\w+|[?&](s|q|search|replyto)=)/i.test(h))
      .slice(0, 12),
  );

  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const descMatch = /<meta[^>]+name=["']description["'][^>]*>/i.exec(html);
  const langMatch = /<html[^>]*\blang=["']([^"']+)["']/i.exec(html);

  const flags: string[] = [];
  let liveScore = 0;
  const add = (pts: number, flag: string) => {
    liveScore += pts;
    flags.push(flag);
  };

  if (spamTotal >= 25) add(26, `Money-term density extreme (${spamTotal} hits across ${spamHits.length} terms)`);
  else if (spamTotal >= 10) add(17, `Elevated money-term density (${spamTotal} hits)`);
  else if (spamTotal >= 4) add(8, `Some commercial keyword noise (${spamTotal} hits)`);

  const spamRatio = bodyText ? spamTotal / Math.max(1, bodyText.split(/\s+/).length) : 0;
  if (spamRatio > 0.02) add(15, "Money terms exceed 2% of on-page text — keyword stuffing signature");
  else if (spamRatio > 0.008) add(7, "Money-term ratio above editorial norm");

  if (hiddenElements >= 8) add(18, `Cloaking-grade hidden markup (${hiddenElements} blocks)`);
  else if (hiddenElements >= 3) add(9, `Hidden DOM nodes present (${hiddenElements})`);

  const ratio = anchors.length ? dofollowExternal / anchors.length : 0;
  if (dofollowExternal >= 25 && ratio > 0.4) add(16, `${dofollowExternal} dofollow outbound links (link-farm ratio)`);
  else if (dofollowExternal >= 12) add(9, `${dofollowExternal} dofollow outbound links`);

  if (sponsoredUgc >= 4) add(-6, "Uses rel=sponsored/ugc — indicates link governance");
  if (clusterHits.length >= 3) add(14, `Contributor-farm language: ${clusterHits.slice(0, 3).join(", ")}`);
  else if (clusterHits.length > 0) add(7, `Guest/contributor signals (${clusterHits.length})`);

  if (hasCommentForm) add(6, "Open comment form — classic parasite injection surface");
  if (h1Count === 0) add(5, "No H1 — templated/auto-generated page shell");
  if (h1Count > 3) add(6, `${h1Count} H1 tags — stuffed template`);
  if (bodyText.split(/\s+/).length < 160) add(12, "Thin content (<160 words)");
  if (bodyText.length > 1400 && spamTotal === 0) add(-7, "Substantial editorial body copy with no money terms");
  if (suspiciousPaths.length >= 4) add(12, `${suspiciousPaths.length} spam-shaped internal paths detected`);
  if (cmsGuess === "WordPress") add(3, "WordPress — largest parasite-SEO attack surface");
  if (generator && /wordpress|joomla|drupal/i.test(generator)) add(3, `Exposed generator meta (${generator})`);
  if (extHosts.length >= 20) add(8, `${uniq(extHosts).length} distinct external destinations`);
  if (langMatch && !/^en/i.test(langMatch[1]) && spamTotal > 3) add(10, `Language/keyword mismatch (${langMatch[1]})`);

  liveScore = clamp(liveScore);

  return {
    title: titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim().slice(0, 240) : null,
    metaDescription: descMatch ? attr(descMatch[0], "content")?.slice(0, 300) ?? null : null,
    lang: langMatch ? langMatch[1] : null,
    wordCount: bodyText ? bodyText.split(/\s+/).length : 0,
    h1Count,
    totalLinks: anchors.length,
    externalLinks: uniq(extHosts).length,
    externalDomains: uniq(extHosts).slice(0, 25),
    dofollowExternal,
    nofollowCount,
    sponsoredUgc,
    hiddenElements,
    spamHits,
    clusterHits,
    generator,
    cmsGuess,
    hasCommentForm,
    suspiciousPaths,
    flags,
    liveScore,
  };
}

export async function runThoroughScan(url: string, _timeoutMs = 12000, _probe: string[] = []): Promise<LiveScan> {
  const { runChecker } = await import('./checker-engine');
  const result = await runChecker(url, 'parasite');
  return result.live;
}

/** Preserve the measured page score; enrich only with supplied, named evidence. */
/* ------------------------------------------------- parasite score model */

export type ParasiteInputs = {
  category: string;
  dr?: unknown;
  ur?: unknown;
  spamScore?: unknown;
  trustFlow?: unknown;
  citationFlow?: unknown;
  referringDomains?: unknown;
  monthlyTraffic?: unknown;
  trafficValue?: unknown;
  ageYears?: unknown;
  dofollowRatio?: unknown;
  foreignTrafficPct?: unknown;
  cms?: string | null;
  guestPosts?: boolean | null;
  commentsOpen?: boolean | null;
  live?: LiveScan | null;
  manualFlags?: string[];
};

const HIGH_PARASITE_CATEGORIES = ["forum", "web2", "guestblog", "marketplace", "directory", "comments", "pdf", "profile"];
const MEDIUM_PARASITE_CATEGORIES = ["blog", "news", "magazine", "medium", "quora", "imageshack", "slideshare"];
const WEIGHTS = {
  spam: 26,
  tfcf: 12,
  trafficMismatch: 14,
  age: 12,
  category: 12,
  contributor: 12,
  live: 22,
  dofollow: 8,
  foreign: 8,
  cms: 6,
} as const;

export function scoreParasite(i: ParasiteInputs): ScoreResult { return assessEvidence(i.live); }

/* ------------------------------------------------------ PBN score model */

export type PbnInputs = {
  dr?: unknown;
  ur?: unknown;
  spamScore?: unknown;
  ahrefsRank?: unknown;
  referringDomains?: unknown;
  monthlyTraffic?: unknown;
  anchorType?: string;
  anchorText?: string;
  placement?: string;
  rel?: string;
  siteWide?: boolean | null;
  indexed?: boolean | null;
  seenCount?: unknown;
  cms?: string | null;
  registrar?: string | null;
  ipBlock?: string | null;
  asn?: string | null;
  templateHash?: string | null;
  price?: unknown;
  live?: LiveScan | null;
  cluster?: { sameIp: number; sameRegistrar: number; sameCms: number; sameTemplate: number; sharedDomainCount: number };
};

const ANCHOR_RISK: Record<string, number> = {
  exact: 95,
  partial: 55,
  branded: 18,
  branded_exact: 35,
  naked: 20,
  generic: 62,
  image: 30,
  unknown: 40,
};
const PLACEMENT_RISK: Record<string, number> = {
  content: 25,
  author_box: 45,
  bio: 48,
  sidebar: 70,
  widget: 74,
  comment: 92,
  profile: 88,
  footer: 86,
  popup: 90,
  unknown: 50,
};

export function scoreBacklink(i: PbnInputs): ScoreResult { return assessEvidence(i.live); }

/* ------------------------------------------------------------- utilities */

export function rootDomain(input: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : "https://" + input.trim());
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return input.trim().toLowerCase().replace(/^https?:\/?\//g, "").replace(/^www\./, "").split("/")[0];
  }
}

export function ipBlockOf(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const p = ip.split(".");
  return p.length === 4 ? `${p[0]}.${p[1]}.${p[2]}.0/24` : null;
}

export function distribution(rows: { verdict: string }[]) {
  const out: Record<Verdict, number> = { unscored: 0, clean: 0, watch: 0, risky: 0, toxic: 0 };
  for (const r of rows) out[(r.verdict as Verdict) in out ? (r.verdict as Verdict) : "unscored"] += 1;
  return out;
}
