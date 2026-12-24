import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPage, sameTarget } from '../src/lib/page-analysis';
import { normalizePublicUrl } from '../src/lib/public-fetch';
import { extractMetrics, buildToolPlan } from '../src/lib/mcp';
import { scoreBacklink, scoreParasite } from '../src/lib/scoring';

const target = 'https://client.example/products/shoes';
test('verifies actual anchor hrefs, not domain mentions or other URLs', () => {
  const html = `<html><head><title>Real article</title></head><body><p>${target} mentioned in text</p><a href="https://client.example.evil.test/products/shoes">wrong host</a><a href="https://client.example/products/boots">wrong page</a><a rel="sponsored nofollow" href="${target}">Right &amp; proper</a></body></html>`;
  const r = inspectPage(html, 'https://publisher.example/article', target);
  const matches = r.links.filter(l => l.matchesTarget);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].anchor, 'Right & proper');
  assert.equal(matches[0].rel, 'sponsored nofollow');
});
test('detects missing backlinks without treating text mentions as links', () => {
  const r = inspectPage(`<p>Visit ${target}</p>`, 'https://publisher.example/article', target);
  assert.equal(r.links.some(l => l.matchesTarget), false);
});
test('matches canonical host/path/query boundaries', () => {
  assert.equal(sameTarget('http://www.client.example/products/shoes/', target), true);
  assert.equal(sameTarget(`${target}?page=2`, target), false);
  assert.equal(sameTarget('javascript:alert(1)', target), false);
});
test('excludes scripts and hidden text from visible word count', () => {
  const r = inspectPage('<body><p>Three visible words</p><script>casino slots viagra</script><div hidden>hidden words</div></body>', 'https://publisher.example');
  assert.equal(r.wordCount, 3);
  assert.equal(r.spamHits.length, 0);
  assert.equal(r.hiddenElements, 1);
});
test('identifies inline-hidden commercial anchors and footer placement', () => {
  const r = inspectPage('<body><footer style="display:none"><a href="https://other.example/">buy backlinks</a></footer></body>', 'https://publisher.example');
  assert.equal(r.links[0].hidden, true);
  assert.equal(r.links[0].placement, 'footer');
  assert.equal(r.checks.find(c => c.id === 'hidden')?.points, 8);
});
test('does not infer spam from a CMS or noindex directive', () => {
  const r = inspectPage('<head><meta name="robots" content="noindex"><link href="/wp-content/style.css"></head><body>Real page.</body>', 'https://publisher.example');
  assert.equal(r.noindex, true);
  assert.equal(r.cmsGuess, 'WordPress');
  assert.equal(r.checks.find(c => c.id === 'platform')?.points, 0);
  assert.equal(r.checks.find(c => c.id === 'indexability')?.points, 0);
});
test('rejects private, reserved, credentialed and non-web destinations', () => {
  for (const url of ['http://localhost', 'http://127.0.0.1', 'http://0x7f000001', 'http://169.254.169.254/', 'http://[::1]', 'http://[::ffff:127.0.0.1]', 'http://192.168.0.1/', 'http://198.51.100.4', 'file:///etc/passwd', 'https://user:pass@example.com', 'https://example.com:5432']) assert.throws(() => normalizePublicUrl(url), url);
  assert.equal(normalizePublicUrl('example.com/path').href, 'https://example.com/path');
});
test('normalizes legacy weighted scores to 0–100', () => {
  const risky = scoreBacklink({ dr: 60, monthlyTraffic: 0, spamScore: 27, anchorType: 'exact', anchorText: 'buy backlinks', placement: 'footer', rel: 'dofollow', siteWide: true, indexed: false });
  const clean = scoreBacklink({ dr: 80, monthlyTraffic: 100000, spamScore: 0, anchorType: 'branded', placement: 'content', rel: 'sponsored', referringDomains: 1000 });
  assert.ok(risky.score >= 60 && risky.score <= 100);
  assert.ok(clean.score < 35 && clean.score < risky.score);
  const p = scoreParasite({ category: 'forum', dr: 60, spamScore: 25, monthlyTraffic: 0, ageYears: 1 });
  assert.ok(p.score > 50 && p.score <= 100);
});
test('imports documented Ahrefs fields without inventing a spam score', () => {
  const values = extractMetrics({ targets: [{ url: 'https://example.com/', domain_rating: 45, org_traffic: 2500, refdomains: 80, url_rating: 12 }] }, 'example.com');
  assert.equal(values.dr, 45); assert.equal(values.traffic, 2500);
  assert.ok(!('spamScore' in values));
  assert.ok(!buildToolPlan('example.com')[0].args.select.includes('spam_score'));
  assert.throws(() => extractMetrics({ domain_rating: -5 }));
  assert.throws(() => extractMetrics({ url: 'other.example', domain_rating: 20 }, 'example.com'));
  assert.throws(() => extractMetrics({ error: 'no data' }));
});
