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
  clean: { label: "Editorially clean", tone: "mint", blurb: "Safe for outreach placement / link acquisition." },
  watch: { label: "Watch list", tone: "amber", blurb: "Usable with editorial guardrails and monitoring." },
  risky: { label: "High parasite risk", tone: "ember", blurb: "Elevated deindex / footer-jelly risk. Limit money anchors." },
  toxic: { label: "Toxic / PBN-grade", tone: "toxic", blurb: "Disavow-grade. Do not pass link equity from this source." },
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
function scoreLiveEvidence(live: LiveScan, input: { dr?: unknown; monthlyTraffic?: unknown; spamScore?: unknown; manualFlags?: string[]; cluster?: { sameIp: number; sameTemplate: number } }): ScoreResult {
  const factors: Factor[] = (live.evidence ?? []).map(e => ({ key: e.id, label: e.title, impact: e.points ? 100 : 0, weight: e.points, points: e.points, detail: e.detail, severity: e.points >= 15 ? "high" : e.status === "review" ? "medium" : e.status === "info" ? "info" : "low" }));
  const add = (key: string, label: string, points: number, detail: string) => factors.push({ key, label, impact: 100, weight: points, points, detail, severity: points >= 15 ? "high" : "medium" });
  const dr = num(input.dr), traffic = num(input.monthlyTraffic), spam = num(input.spamScore);
  if (dr !== null && traffic !== null && dr >= 40 && traffic / dr < 1) add("metric-demand", "Authority / traffic mismatch", 8, `Imported DR ${dr} and ${traffic} monthly visits warrant review; they do not establish a link network.`);
  if (spam !== null && spam > 0) add("manual-spam", "Manual spam indicator", Math.round(clamp(spam / 30, 0, 1) * 20), `Analyst-supplied legacy indicator ${spam}/30. This is not an Ahrefs metric.`);
  for (const [index, flag] of (input.manualFlags ?? []).slice(0, 10).entries()) add(`manual-flag-${index}`, "Analyst review flag", 3, flag);
  if (input.cluster) {
    const network = factors.find(f => f.key === "network");
    const points = input.cluster.sameIp >= 2 ? Math.min(8, input.cluster.sameIp * 2) : 0;
    if (network) Object.assign(network, { points, weight: points, impact: points ? 100 : 0, detail: `${input.cluster.sameIp} other tracked domains share this IP block. Shared hosting and CDNs do not prove common ownership.`, severity: points ? "medium" : "info" });
  }
  const score = Math.round(clamp(factors.reduce((sum, f) => sum + f.points, 0)));
  const recommendations = factors.filter(f => f.severity === "high" || f.severity === "medium").map(f => f.detail);
  recommendations.push("Page-level evidence is incomplete. Validate editorial relevance and domain history; do not disavow solely on a heuristic score.");
  return { score, verdict: parasiteVerdict(score), factors, recommendations };
}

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

export function scoreParasite(i: ParasiteInputs): ScoreResult {
  if (i.live?.ok && i.live.evidence) return scoreLiveEvidence(i.live, i);
  const factors: Factor[] = [];
  const recs: string[] = [];

  const push = (key: string, label: string, impact: number, weight: number, detail: string, severity: Factor["severity"]) => {
    const points = (clamp(impact) / 100) * weight;
    factors.push({ key, label, impact: clamp(impact), weight, points: Number(points.toFixed(1)), detail, severity });
  };

  const spam = num(i.spamScore);
  if (spam === null) push("spam", "Manual spam indicator", 0, WEIGHTS.spam, "No manual spam indicator supplied; this factor is excluded.", "info");
  else
    push(
      "spam",
      "Manual spam indicator",
      (spam / 30) * 100,
      WEIGHTS.spam,
      `Spam Score ${spam}/30 (${spam >= 20 ? "flagged as spam by third-party models" : spam >= 10 ? "elevated" : "within tolerance"}).`,
      spam >= 20 ? "high" : spam >= 10 ? "medium" : "low",
    );

  const tf = num(i.trustFlow);
  const cf = num(i.citationFlow);
  if (tf !== null && cf !== null && cf > 0) {
    const r = tf / cf;
    push("tfcf", "Trust / Citation Flow ratio", r < 0.35 ? 95 : r < 0.5 ? 70 : r < 0.7 ? 40 : 12, WEIGHTS.tfcf,
      `TF/CF = ${r.toFixed(2)} — ${r < 0.5 ? "flow without trust, classic link-network signature" : "trust keeps pace with flow"}.`,
      r < 0.5 ? "high" : "low");
  } else if (num(i.dr) !== null && num(i.ur) !== null) {
    const d = num(i.dr) ?? 0;
    const u = num(i.ur) ?? 0;
    push("tfcf", "DR / UR balance", d > 0 && u / d < 0.2 ? 78 : 25, WEIGHTS.tfcf,
      `DR ${d} vs UR ${u} — ${u / (d || 1) < 0.2 ? "domain authority not backed by URL-level authority" : "healthy distribution"}.`,
      "medium");
  }

  const dr = num(i.dr);
  const traffic = num(i.monthlyTraffic);
  if (dr !== null && traffic !== null && dr > 15) {
    const perDr = traffic / dr;
    push("trafficMismatch", "Authority vs traffic mismatch", perDr < 0.4 ? 92 : perDr < 2 ? 62 : perDr < 8 ? 30 : 10, WEIGHTS.trafficMismatch,
      `${traffic.toLocaleString()} visits against DR ${dr} (${perDr.toFixed(1)} visits per DR pt) — ${perDr < 2 ? "authority looks manufactured" : "traffic corroborates authority"}.`,
      perDr < 2 ? "high" : "low");
  }

  const age = num(i.ageYears);
  if (age !== null) {
    const mismatch = dr !== null && dr > 40 && age < 2 ? 95 : dr !== null && dr > 25 && age < 3 ? 72 : age < 1 ? 62 : age < 3 ? 32 : 10;
    push("age", "Domain age integrity", mismatch, WEIGHTS.age,
      `Registered ${age} year(s)${dr !== null ? ` with DR ${dr}` : ""} — ${mismatch > 60 ? "aged authority does not match the trust profile" : "consistent ageing"}.`,
      mismatch > 60 ? "high" : "low");
  }

  const cat = (i.category || "").toLowerCase();
  const catImpact = HIGH_PARASITE_CATEGORIES.includes(cat) ? 88 : MEDIUM_PARASITE_CATEGORIES.includes(cat) ? 55 : 25;
  push("category", "Parasite surface class", catImpact, WEIGHTS.category,
    `Class "${i.category || "uncategorised"}" — ${catImpact > 80 ? "open-injection surfaces historically abused for parasite SEO" : catImpact > 50 ? "contributor or UGC surfaces that are frequently exploited" : "editorially gated"}.`,
    catImpact > 80 ? "high" : catImpact > 50 ? "medium" : "low");

  const contributor = (i.guestPosts ? 55 : 0) + (i.commentsOpen ? 35 : 0);
  if (contributor > 0)
    push("contributor", "Open contribution vectors", contributor, WEIGHTS.contributor,
      [i.guestPosts && "accepts guest/contributor posts", i.commentsOpen && "comment forms open"].filter(Boolean).join("; ") + ".",
      contributor > 70 ? "high" : "medium");

  const dofollow = num(i.dofollowRatio);
  if (dofollow !== null)
    push("dofollow", "Dofollow link policy", dofollow > 80 ? 78 : dofollow > 55 ? 45 : 15, WEIGHTS.dofollow,
      `${dofollow}% of outbound links pass equity — ${dofollow > 80 ? "no moderation on link graph" : "governed"}.`, "medium");

  const foreign = num(i.foreignTrafficPct);
  if (foreign !== null)
    push("foreign", "Traffic geography mismatch", foreign > 65 ? 85 : foreign > 40 ? 55 : 15, WEIGHTS.foreign,
      `${foreign}% of traffic from non-target geos — ${foreign > 65 ? "consistent with hijacked/parasite subfolder" : "explainable"}.`, "medium");

  if (i.cms)
    push("cms", "Platform risk", /wordpress|joomla|drupal/i.test(i.cms) ? 62 : 28, WEIGHTS.cms,
      `${i.cms} — ${/wordpress|joomla|drupal/i.test(i.cms) ? "highest incidence of hacked-subfolder parasite attacks" : "managed platform"}.`, "low");

  const live = i.live;
  if (live && live.ok) {
    push("live", "On-page deep crawl", live.liveScore, WEIGHTS.live,
      live.flags.length ? live.flags.slice(0, 3).join(" · ") : "Deep crawl found no injection, cloaking or stuffing signatures.",
      live.liveScore > 60 ? "high" : live.liveScore > 30 ? "medium" : "low");
  } else if (live && !live.ok) {
    push("live", "On-page deep crawl", 45, WEIGHTS.live, `Live crawl unavailable (${live.error ?? `HTTP ${live.status}`}) — verify manually.`, "medium");
  }

  if (live && live.externalDomains.length > 0) {
    const crossLinkHosts = live.externalDomains.filter((d) => /(blog|press|medium|wordpress|tumblr|wixspace|webflow|sites)/i.test(d));
    if (crossLinkHosts.length >= 3)
      push("footprint", "Cross-linking footprint", Math.min(100, crossLinkHosts.length * 12), 8,
        `${crossLinkHosts.length} links point at other web-2.0 / site-builder hosts.`, "medium");
  }

  for (const f of i.manualFlags ?? []) {
    push("manual", "Manual analyst flag", 70, 6, f, "high");
  }

  const applicable = factors.filter((f) => f.severity !== "info");
  const weightSum = applicable.reduce((s, f) => s + f.weight, 0) || 1;
  const earned = applicable.reduce((s, f) => s + f.points, 0);
  const score = Math.round(clamp((earned / weightSum) * 100));
  const verdict = parasiteVerdict(score);

  if (verdict === "toxic") recs.push("Disavow at root-domain level and remove any moneyed anchors inherited from this source.");
  if (verdict === "risky") recs.push("Strip exact-match anchors, request rel=\"sponsored\", and cap placements to 1 per root domain.");
  if (live?.hasCommentForm) recs.push("Site exposes comment forms — monitor for parasite injection of your brand terms.");
  if (contributor > 0) recs.push("Contributor surface is open: verify editorial gate before pitching a placement.");
  if (live && live.hiddenElements >= 3) recs.push("Hidden DOM markup detected — run a rendered-vs-raw cloaking diff.");
  if (spam !== null && spam >= 20) recs.push("Pull full anchor distribution via Ahrefs MCP `anchor_texts` before any acquisition.");
  if (!recs.length) recs.push("Proceed with normal editorial standards; re-audit quarterly.");

  return { score, verdict, factors: factors.sort((a, b) => b.points - a.points), recommendations: uniq(recs) };
}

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

export function scoreBacklink(i: PbnInputs): ScoreResult {
  if (i.live?.ok && i.live.evidence) return scoreLiveEvidence(i.live, i);
  const factors: Factor[] = [];
  const recs: string[] = [];
  const push = (key: string, label: string, impact: number, weight: number, detail: string, severity: Factor["severity"]) => {
    const points = (clamp(impact) / 100) * weight;
    factors.push({ key, label, impact: clamp(impact), weight, points: Number(points.toFixed(1)), detail, severity });
  };

  const spam = num(i.spamScore);
  push("spam", "Spam Score", spam === null ? 0 : (spam / 30) * 100, 24,
    spam === null ? "No manual spam indicator supplied; this factor is excluded." : `Spam Score ${spam}/30 on the source root domain.`,
    spam === null ? "info" : spam >= 18 ? "high" : spam >= 8 ? "medium" : "low");

  const dr = num(i.dr);
  const traffic = num(i.monthlyTraffic);
  if (dr !== null && traffic !== null) {
    const ratio = traffic / Math.max(1, dr);
    push("trafficMismatch", "Paid-inventory signal (DR vs traffic)", ratio < 0.3 ? 96 : ratio < 1 ? 80 : ratio < 5 ? 45 : 12, 20,
      `DR ${dr} but only ${traffic} monthly visits — ${ratio < 1 ? "authority not supported by real demand; typical of for-sale PBN inventory" : "traffic profile supports the DR"}.`,
      ratio < 1 ? "high" : "low");
  }
  if (dr !== null) {
    const rank = num(i.ahrefsRank);
    if (rank !== null && rank > 6_000_000 && dr > 20)
      push("rank", "DR / Rank contradiction", 88, 14, `Rank ${rank.toLocaleString()} contradicts DR ${dr} — metric inflation detected.`, "high");
  }
  const refs = num(i.referringDomains);
  if (refs !== null && dr !== null && dr > 25 && refs < 25)
    push("refs", "Thin refdomain graph", 84, 14, `Only ${refs} referring domains at DR ${dr} — authority is not distributable.`, "high");
  else if (refs !== null) push("refs", "Refdomain graph depth", refs < 15 ? 72 : refs < 60 ? 42 : 14, 10, `${refs} referring domains on the source root.`, refs < 15 ? "high" : "low");

  const at = (i.anchorType || "unknown").toLowerCase();
  let anchorImpact = ANCHOR_RISK[at] ?? 45;
  const anchor = (i.anchorText || "").toLowerCase();
  const moneyHit = MONEY_ANCHOR_TERMS.some((t) => anchor.includes(t.trim().toLowerCase()));
  if (moneyHit && at !== "branded") anchorImpact = Math.max(anchorImpact, 90);
  push("anchor", "Anchor profile", anchorImpact, 18,
    `"${i.anchorText || "—"}" typed as ${at}${moneyHit ? " and contains a commercial/money term" : ""}.`,
    anchorImpact > 70 ? "high" : anchorImpact > 45 ? "medium" : "low");

  const place = (i.placement || "unknown").toLowerCase();
  const placeImpact = PLACEMENT_RISK[place] ?? 50;
  push("placement", "Link placement", i.siteWide ? Math.max(placeImpact, 90) : placeImpact, 14,
    `${i.siteWide ? "Site-wide " : ""}${place} placement${i.siteWide ? " on every template page" : ""}.`,
    placeImpact > 70 ? "high" : placeImpact > 45 ? "medium" : "low");

  const rel = (i.rel || "").toLowerCase();
  if (rel === "dofollow" || rel === "" || rel === "follow")
    push("rel", "Equity passing", 62, 8, "Link passes PageRank without rel=sponsored/ugc governance.", "medium");
  else push("rel", "Equity passing", 14, 8, `rel="${rel}" — flagged, lower risk of being read as paid link.", `, "low");

  const seen = num(i.seenCount);
  if (seen !== null && seen > 0) push("churn", "Index churn", seen > 14 ? 20 : seen > 6 ? 45 : 65, 10,
    `Seen ${seen} times in the index window — ${seen < 7 ? "very short-lived, likely purchased placement" : "stable inventory"}.`,
    seen < 7 ? "high" : "low");

  if (i.indexed === false) push("indexed", "Indexation", 90, 10, "Source URL is not indexed — link equity cannot flow.", "high");

  const c = i.cluster;
  if (c) {
    if (c.sameIp >= 3) push("clusterIp", "IP / C-block cluster", Math.min(100, 55 + c.sameIp * 8), 22,
      `${c.sameIp} other tracked sources share IP block ${i.ipBlock ?? "unknown"} — footprint network detected.`, "high");
    if (c.sameTemplate >= 2) push("clusterTemplate", "Template fingerprint", Math.min(100, 60 + c.sameTemplate * 10), 20,
      `${c.sameTemplate} sources match template hash ${i.templateHash ?? "n/a"} — identical theme build.`, "high");
    if (c.sameRegistrar >= 4) push("clusterRegistrar", "Registrar concentration", Math.min(100, 40 + c.sameRegistrar * 6), 12,
      `${c.sameRegistrar} sources registered via ${i.registrar ?? "the same registrar"}.`, "medium");
    if (c.sameCms >= 4) push("clusterCms", "CMS concentration", Math.min(100, 35 + c.sameCms * 5), 10,
      `${c.sameCms} sources run ${i.cms ?? "the same CMS"}.`, "medium");
    if (c.sharedDomainCount >= 3) push("clusterShared", "Cross-network overlap", Math.min(100, 30 + c.sharedDomainCount * 8), 10,
      `${c.sharedDomainCount} shared root domains across your tracked network.`, "medium");
  }

  const live = i.live;
  if (live && live.ok) {
    push("live", "Deep crawl of source page", live.liveScore, 18,
      live.flags.length ? live.flags.slice(0, 3).join(" · ") : "Source page crawled clean.",
      live.liveScore > 55 ? "high" : live.liveScore > 30 ? "medium" : "low");
  }

  const applicable = factors.filter((f) => f.severity !== "info");
  const weightSum = applicable.reduce((s, f) => s + f.weight, 0) || 1;
  const earned = applicable.reduce((s, f) => s + f.points, 0);
  const score = Math.round(clamp((earned / weightSum) * 100));
  const verdict = parasiteVerdict(score);

  if (c && (c.sameIp >= 3 || c.sameTemplate >= 2)) recs.push("Cluster footprint confirmed — treat the whole block as one network and disavow collectively.");
  if (anchorImpact > 70) recs.push("Re-negotiate to branded or naked anchor; exact-match money anchors are the top manual-action trigger.");
  if (placeImpact > 70) recs.push("Site-wide/footer placements dilate footprints — request in-content placement or drop.");
  if (spam !== null && spam >= 18) recs.push("Spam Score above 18: add to disavow file with `domain:` prefix.");
  if (rel === "dofollow" && pricePaid(i)) recs.push("Paid dofollow placement without rel=\"sponsored\" is a guideline violation — add sponsorship markup.");
  if (live?.hasCommentForm && place === "comment") recs.push("Comment links are UGC: they should never carry money anchors.");
  if (!recs.length) recs.push("Acceptable profile. Track indexation weekly via Ahrefs MCP `live_url_stats`.");

  return { score, verdict, factors: factors.sort((a, b) => b.points - a.points), recommendations: uniq(recs) };
}

const pricePaid = (i: PbnInputs & { price?: unknown }) => num((i as { price?: unknown }).price) !== null;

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
