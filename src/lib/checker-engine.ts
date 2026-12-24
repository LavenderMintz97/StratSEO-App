import { randomUUID } from 'node:crypto';
import robotsParser from 'robots-parser';
import { inspectPage } from './page-analysis';
import { fetchPublicPage, normalizePublicUrl } from './public-fetch';
import { ipBlockOf, parasiteVerdict, type LiveScan } from './scoring';
import type { CheckerMode, CheckerResult } from './checker-types';

type Peer = { sourceDomain: string; ipBlock: string | null };

export async function runChecker(urlInput: string, mode: CheckerMode, targetInput?: string, peers?: Peer[]): Promise<CheckerResult> {
  const start = Date.now();
  const requested = normalizePublicUrl(urlInput).href;
  const target = mode === 'backlink' && targetInput?.trim() ? normalizePublicUrl(targetInput).href : null;
  if (mode === 'backlink' && !target) throw new Error('Enter the target URL to verify the backlink on the source page.');
  const policies = new Map<string, { found: boolean; text: string; sitemap: string | null }>();
  const checkRobots = async (url: URL) => {
    if (!policies.has(url.origin)) {
      const robotsUrl = new URL('/robots.txt', url).href;
      const res = await fetchPublicPage(robotsUrl, { timeoutMs: 5000, maxBytes: 250_000, maxRedirects: 2 }).catch(() => null);
      if (res && res.status >= 500) throw new Error('The site’s robots.txt is temporarily unavailable. Try again when the website is responding.');
      const text = res?.status === 200 && !res.body.trim().startsWith('<') ? res.body : '';
      policies.set(url.origin, { found: Boolean(text), text, sitemap: /^sitemap\s*:\s*(\S+)/im.exec(text)?.[1] ?? null });
    }
    const policy = policies.get(url.origin)!;
    if (policy.text && robotsParser(new URL('/robots.txt', url).href, policy.text).isAllowed(url.href, 'ParasiteCheck') === false) throw new Error('This page blocks ParasiteCheck in robots.txt. The checker respects that rule; choose an allowed public page.');
  };
  const response = await fetchPublicPage(requested, { timeoutMs: 22000, beforeRequest: checkRobots });
  if (response.status < 200 || response.status >= 300) throw new Error(`The website returned HTTP ${response.status}. No risk score was generated for its error page. Try a reachable public page.`);
  const contentType = response.headers['content-type'] ?? '';
  if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) throw new Error(`This URL returned ${contentType || 'an unknown content type'}, not an HTML page. Check a web page rather than a PDF, image or feed.`);
  const parsed = inspectPage(response.body, response.finalUrl, target);
  if (/just a moment|checking your browser|verify you are human|access denied/i.test(parsed.title ?? '') && parsed.wordCount < 600) throw new Error('The site returned a bot-challenge page instead of its content. No score was generated. Try another publicly accessible page.');
  const domain = new URL(response.finalUrl).hostname.replace(/^www\./, '');
  const ipBlock = ipBlockOf(response.ip);
  const sharedDomains = [...new Set((peers ?? []).filter(p => p.ipBlock && p.ipBlock === ipBlock && p.sourceDomain !== domain).map(p => p.sourceDomain))];
  const checks = [...parsed.checks];
  checks.unshift({ id: 'http', title: 'Page availability', status: 'pass', points: 0, detail: `HTTP ${response.status}; ${response.redirects} redirects; ${(response.bytes / 1024).toFixed(1)} KB of HTML fetched from ${new URL(response.finalUrl).host}.` });
  const robots = policies.get(new URL(response.finalUrl).origin);
  checks.push({ id: 'robots', title: 'Robots.txt policy', status: 'info', points: 0, detail: robots?.found ? 'The page is allowed for this scanner by the observed robots.txt policy.' : 'No readable robots.txt policy was found. This does not indicate spam.' });
  checks.push({ id: 'network', title: 'PBN infrastructure overlap', status: sharedDomains.length > 1 ? 'review' : 'info', points: sharedDomains.length > 1 ? Math.min(8, sharedDomains.length * 2) : 0, detail: peers ? `${sharedDomains.length} other workspace domains share ${ipBlock ?? response.ip}; compared with ${new Set(peers.map(p => p.sourceDomain)).size} saved sources. Shared hosting/CDNs can explain overlap and do not prove common ownership.` : `Resolved IP: ${response.ip}. Save multiple source domains to compare network footprints. A single page cannot establish PBN ownership.`, evidence: sharedDomains });
  const matches = target ? parsed.links.filter(l => l.matchesTarget) : [];
  if (target) {
    checks.unshift({ id: 'backlink', title: 'Backlink verification', status: matches.length ? 'pass' : 'review', points: 0, detail: matches.length ? `${matches.length} anchor href(s) match the target host, path and query. Text mentions and links to other paths do not count.` : 'No matching anchor href in the returned HTML. A JavaScript-inserted link may exist in the browser; it is not verified by this scan.', evidence: matches.map(l => `“${l.anchor}” · ${l.rel} · ${l.placement}`) });
    const hiddenMatches = matches.filter(l => l.hidden);
    if (hiddenMatches.length) checks.push({ id: 'target-hidden', title: 'Target-link visibility', status: 'review', points: 12, detail: `${hiddenMatches.length} matching link(s) are inside inline-hidden elements. Review the rendered page before approving this placement.` });
    const placed = matches.filter(l => ['footer', 'sidebar', 'comment'].includes(l.placement) && l.rel === 'dofollow');
    if (placed.length) checks.push({ id: 'placement', title: 'Target-link placement', status: 'review', points: 6, detail: `${placed.length} followed target link(s) are in footer, sidebar or comment markup. This is not enough evidence to establish a site-wide placement.` });
  }
  const score = Math.min(100, checks.reduce((sum, c) => sum + c.points, 0));
  const verdict = parasiteVerdict(score);
  const indexHeader = Array.isArray(response.headers['x-robots-tag']) ? response.headers['x-robots-tag'].join(', ') : response.headers['x-robots-tag'] ?? '';
  const noindex = parsed.noindex || /\b(noindex|none)\b/i.test(indexHeader);
  if (noindex && !parsed.noindex) {
    const finding = checks.find(c => c.id === 'indexability')!;
    finding.status = 'review';
    finding.detail = `X-Robots-Tag header declares “${indexHeader}”. Actual search index status is not verified.`;
  }
  const live: LiveScan = {
    ranAt: new Date().toISOString(), requestedUrl: requested, finalUrl: response.finalUrl, ok: true, status: response.status, redirectHops: response.redirects, responseMs: Date.now() - start, bytes: response.bytes,
    title: parsed.title, metaDescription: parsed.metaDescription, lang: parsed.lang, wordCount: parsed.wordCount, h1Count: parsed.h1Count, totalLinks: parsed.links.length, externalLinks: parsed.externalLinks, externalDomains: parsed.externalDomains.slice(0, 100), dofollowExternal: parsed.dofollowExternal, nofollowCount: parsed.nofollowCount, sponsoredUgc: parsed.sponsoredUgc, hiddenElements: parsed.hiddenElements, spamHits: parsed.spamHits, clusterHits: parsed.clusterHits, generator: parsed.generator, cmsGuess: parsed.cmsGuess, hasCommentForm: parsed.hasCommentForm,
    robots: { found: robots?.found ?? false, sitemap: robots?.sitemap ?? null, blocksAdmin: /disallow:.*(wp-admin|\/admin)/i.test(robots?.text ?? '') }, suspiciousPaths: [], flags: checks.filter(c => c.status === 'review').map(c => c.detail), liveScore: score,
    evidence: checks,
    probeHits: matches.map(l => ({ term: l.anchor, count: 1, inHref: true })),
  };
  return {
    id: randomUUID(), mode, url: requested, targetUrl: target, domain, checkedAt: live.ranAt, durationMs: Date.now() - start, score, verdict,
    summary: score < 25 ? 'Few risk indicators in the fetched page. This is not a guarantee of domain quality or an endorsement of the placement.' : 'Review the evidence below before approving this publisher or link. Signals are heuristic and require context.',
    checks, links: parsed.links.slice(0, 200), live, page: { canonical: parsed.canonical, robotsMeta: [parsed.robotsMeta, indexHeader].filter(Boolean).join(', ') || null, noindex, https: response.finalUrl.startsWith('https:') },
    network: { ip: response.ip, ipBlock, sharedDomains, comparedSources: new Set((peers ?? []).map(p => p.sourceDomain)).size, scope: peers ? 'workspace' : 'page-only' },
    backlink: target ? { targetUrl: target, found: matches.length > 0, matches: matches.slice(0, 50) } : null,
    limitations: ['One public HTML page, not a whole-site crawl. JavaScript is not rendered and cloaking is not proven by static HTML.', 'DR, traffic, domain age, ownership and historical link patterns are unavailable unless supplied by a verified data source.', 'This is a ParasiteCheck heuristic risk score, not an Ahrefs metric or a calibrated probability of PBN membership.', 'Do not disavow links solely on this score. Validate ownership, topical relevance and evidence manually.'],
  };
}
