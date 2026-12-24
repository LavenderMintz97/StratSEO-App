import { load } from 'cheerio';
import type { CheckedLink, Finding } from './checker-types';

const MONEY_TERMS = ['casino', 'slots', 'viagra', 'cialis', 'payday loans', 'buy backlinks', 'cheap backlinks', 'online betting', 'replica watches'];
const CONTRIBUTOR_TERMS = ['write for us', 'submit an article', 'guest post', 'become a contributor', 'paid posts'];
export function sameTarget(href: string, target: string) {
  try {
    const a = new URL(href), b = new URL(target);
    const host = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, '');
    return host(a) === host(b) && a.pathname.replace(/\/$/, '') === b.pathname.replace(/\/$/, '') && a.search === b.search;
  } catch { return false; }
}

/** Static HTML evidence only. Hidden UI and commercial topics alone do not prove abuse. */
export function inspectPage(html: string, url: string, targetUrl: string | null = null) {
  const $ = load(html);
  const title = $('title').first().text().trim().slice(0, 240) || null;
  const metaDescription = $('meta[name="description" i]').attr('content')?.slice(0, 400) ?? null;
  const generator = $('meta[name="generator" i]').attr('content')?.slice(0, 120) ?? null;
  const canonicalRaw = $('link[rel="canonical" i]').attr('href');
  let canonical: string | null = null;
  try { if (canonicalRaw) canonical = new URL(canonicalRaw, url).href; } catch { /* malformed canonical */ }
  const robotsMeta = $('meta[name="robots" i]').attr('content') ?? null;
  const noindex = /\b(noindex|none)\b/i.test(robotsMeta ?? '');
  const lower = html.toLowerCase();
  const cmsGuess = /wp-content|wp-includes/.test(lower) ? 'WordPress' : /cdn.shopify/.test(lower) ? 'Shopify' : /wixstatic/.test(lower) ? 'Wix' : /squarespace/.test(lower) ? 'Squarespace' : /drupal/.test(generator ?? '') ? 'Drupal' : null;
  $('script, style, noscript, template').remove();
  const hiddenSelector = '[hidden], [style*="display"], [style*="visibility"], [style*="font-size"]';
  const hiddenNodes = $(hiddenSelector).filter((_, el) => {
    const style = $(el).attr('style') ?? '';
    return $(el).attr('hidden') !== undefined || /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?:px|em|rem)?(?:;|$)/i.test(style);
  });
  const hiddenElements = hiddenNodes.length;
  hiddenNodes.attr('data-audit-hidden', 'true');
  const host = new URL(url).hostname.replace(/^www\./, '');
  let base = url;
  try { const baseHref = $('base[href]').attr('href'); if (baseHref) base = new URL(baseHref, url).href; } catch { /* ignore invalid base */ }
  const links: CheckedLink[] = [];
  $('a[href]').each((_, el) => {
    const node = $(el);
    const raw = node.attr('href') ?? '';
    if (!raw || raw.startsWith('#')) return;
    let destination: URL;
    try { destination = new URL(raw, base); } catch { return; }
    if (!['http:', 'https:'].includes(destination.protocol)) return;
    const destHost = destination.hostname.replace(/^www\./, '');
    const placement = node.closest('footer').length ? 'footer' : node.closest('aside').length ? 'sidebar' : node.closest('nav').length ? 'navigation' : node.closest('[id*="comment"], [class*="comment"]').length ? 'comment' : 'content';
    links.push({ href: destination.href.slice(0, 2048), anchor: (node.text().trim() || node.find('img').attr('alt') || '[no anchor text]').replace(/\s+/g, ' ').slice(0, 240), rel: (node.attr('rel') ?? '').toLowerCase() || 'dofollow', external: destHost !== host && !destHost.endsWith(`.${host}`), hidden: node.closest('[data-audit-hidden]').length > 0, placement, matchesTarget: targetUrl ? sameTarget(destination.href, targetUrl) : false });
  });
  hiddenNodes.remove();
  $('body').find('p,div,section,article,li,h1,h2,h3,h4,br,td').append(' ');
  const text = $('body').text().replace(/\s+/g, ' ').trim();
  const wordCount = text ? text.split(/\s+/).length : 0;
  const spamHits = MONEY_TERMS.map(term => ({ term, count: (text.match(new RegExp(`\\b${term}\\b`, 'gi')) ?? []).length })).filter(h => h.count > 0);
  const totalHits = spamHits.reduce((s, h) => s + h.count, 0);
  const density = totalHits / Math.max(1, wordCount);
  const clusterHits = CONTRIBUTOR_TERMS.filter(t => text.toLowerCase().includes(t));
  const hasCommentForm = $('form').toArray().some(el => /comment|respond/i.test(`${$(el).attr('action')} ${$(el).attr('id')}`));
  const external = links.filter(l => l.external);
  const dofollow = external.filter(l => !/\b(nofollow|ugc|sponsored)\b/.test(l.rel));
  const sponsoredUgc = external.filter(l => /\b(ugc|sponsored)\b/.test(l.rel)).length;
  const hiddenCommercial = external.filter(l => l.hidden && MONEY_TERMS.some(t => l.anchor.toLowerCase().includes(t)));
  const externalDomains = [...new Set(external.map(l => new URL(l.href).hostname))];
  const checks: Finding[] = [];
  const add = (id: string, title: string, status: Finding['status'], points: number, detail: string, evidence?: string[]) => checks.push({ id, title, status, points, detail, evidence });
  const topicRisk = totalHits >= 6 && density > .015 ? 20 : totalHits >= 3 && density > .008 ? 9 : 0;
  add('topics', 'Commercial-topic concentration', topicRisk ? 'review' : 'pass', topicRisk, `${totalHits} lexicon matches in ${wordCount.toLocaleString()} visible words (${(density * 100).toFixed(2)}%). Topic relevance needs an analyst review; commercial content is not inherently spam.`, spamHits.map(h => `${h.term} × ${h.count}`));
  add('hidden', 'Hidden outbound links', hiddenCommercial.length ? 'review' : 'pass', Math.min(25, hiddenCommercial.length * 8), `${hiddenCommercial.length} hidden links with commercial anchors; ${hiddenElements} inline-hidden elements observed. Menus and accessible UI can legitimately contain hidden elements.`, hiddenCommercial.slice(0, 5).map(l => l.href));
  const outboundRisk = dofollow.length > 40 && dofollow.length / Math.max(links.length, 1) > .65 ? 18 : 0;
  add('outbound', 'Outbound link profile', outboundRisk ? 'review' : 'pass', outboundRisk, `${external.length} external links to ${externalDomains.length} hosts; ${dofollow.length} without nofollow, ugc or sponsored. A high count is a review signal, not proof of a link network.`);
  add('content', 'Content depth', wordCount < 120 ? 'review' : 'pass', wordCount < 120 ? 8 : 0, `${wordCount.toLocaleString()} visible words. Short utility pages can be legitimate; JavaScript-rendered text is not included.`);
  const contributorRisk = clusterHits.length >= 2 && topicRisk > 0 ? 12 : 0;
  add('contributor', 'Publishing & contribution signals', clusterHits.length ? 'info' : 'pass', contributorRisk, clusterHits.length ? 'Contributor language is present. Review editorial controls before accepting a placement.' : 'No contributor-recruitment phrases found in the returned page.', clusterHits);
  add('indexability', 'Indexing directives', noindex ? 'review' : 'pass', 0, noindex ? `Page declares “${robotsMeta}”. This requests exclusion from search results; it does not confirm current index status.` : 'No noindex directive in the page HTML. Actual search-engine indexation is not verified.');
  add('canonical', 'Canonical URL', canonical ? 'pass' : 'info', 0, canonical ? `Declared canonical: ${canonical}` : 'No canonical URL declared in the returned document.');
  add('platform', 'Platform fingerprint', 'info', 0, cmsGuess ? `${cmsGuess} signals observed. Using the same CMS or CDN is not proof of PBN ownership.` : 'No supported CMS fingerprint detected. No platform assumption is included in the score.');
  return { title, metaDescription, generator, canonical, robotsMeta, noindex, cmsGuess, links, checks, text, wordCount, h1Count: $('h1').length, lang: $('html').attr('lang') ?? null, spamHits, clusterHits, hasCommentForm, hiddenElements, externalDomains, externalLinks: external.length, dofollowExternal: dofollow.length, nofollowCount: external.length - dofollow.length, sponsoredUgc };
}
