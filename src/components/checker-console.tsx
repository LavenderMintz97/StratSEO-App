"use client";

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import { CHECKER_GRADES, type CheckerMode, type CheckerResult } from '@/lib/checker-types';
import { Icon } from './ui';

export function CheckerConsole({ initialMode = 'parasite', initialUrl = '', initialTarget = '' }: { initialMode?: CheckerMode; initialUrl?: string; initialTarget?: string }) {
  const [mode, setMode] = useState<CheckerMode>(initialMode);
  const [url, setUrl] = useState(initialUrl);
  const [targetUrl, setTarget] = useState(initialTarget);
  const [save, setSave] = useState(true);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<CheckerResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'findings' | 'links' | 'details'>('findings');
  const [linkQuery, setLinkQuery] = useState('');
  const [reviewOnly, setReviewOnly] = useState(false);
  const output = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [running]);
  useEffect(() => () => abort.current?.abort(), []);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true); setElapsed(0); setError(null); setResult(null); setTab('findings'); setReviewOnly(false);
    abort.current = new AbortController();
    try {
      const data = await api<CheckerResult>('/api/checker', { method: 'POST', body: JSON.stringify({ url, mode, targetUrl, save }), signal: abort.current.signal });
      setResult(data);
      setTimeout(() => output.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') setError('Check cancelled. You can start another scan when ready.');
      else setError(err instanceof Error ? err.message : 'The check could not be completed. Please try again.');
    } finally { setRunning(false); }
  }
  async function saveResult() {
    if (!result) return;
    setSaving(true); setError(null);
    try {
      const saved = await api<NonNullable<CheckerResult['saved']>>('/api/checker/save', { method: 'POST', body: JSON.stringify({ scanId: result.id }) });
      setResult({ ...result, saved });
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save this scan.'); }
    finally { setSaving(false); }
  }
  function download() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = href; anchor.download = `parasitecheck-${result.domain}.json`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(href), 500);
  }
  const grade = result ? CHECKER_GRADES[result.verdict] : null;
  const displayedLinks = result?.links.filter(l => `${l.anchor} ${l.href}`.toLowerCase().includes(linkQuery.toLowerCase())) ?? [];

  return (
    <div className="checker-console">
      <div className="checker-heading">
        <div className="checker-eyebrow"><span className="checker-dot" /> LIVE WEBSITE ANALYSIS <span className="checker-version">02 / CHECKER</span></div>
        <h1>Know the risk. <span>Before the link.</span></h1>
        <p>Check a publisher for parasite SEO signals, or verify a backlink and investigate its PBN footprint. Start with a URL—not a spreadsheet.</p>
      </div>

      <div className="checker-start-grid">
        <section className="checker-tool" aria-label="Website checker">
          <div className="checker-modes" role="tablist" aria-label="Check type">
            <button type="button" role="tab" aria-selected={mode === 'parasite'} className={mode === 'parasite' ? 'active' : ''} onClick={() => { setMode('parasite'); setError(null); }} disabled={running}>
              <Icon name="shield" className="h-5 w-5" /><span><strong>Parasite SEO</strong><small>Inspect a publisher page</small></span><span className="checker-radio" />
            </button>
            <button type="button" role="tab" aria-selected={mode === 'backlink'} className={mode === 'backlink' ? 'active' : ''} onClick={() => { setMode('backlink'); setError(null); }} disabled={running}>
              <Icon name="link" className="h-5 w-5" /><span><strong>Backlink & PBN</strong><small>Verify a referring-page link</small></span><span className="checker-radio" />
            </button>
          </div>
          <form onSubmit={run} className="checker-form">
            <div className="checker-form-title"><h2>{mode === 'parasite' ? 'Check a website for parasite SEO' : 'Check a backlink & its source'}</h2><span className="checker-pill">LIVE CRAWL</span></div>
            <label htmlFor="check-url">{mode === 'parasite' ? 'Website or page URL' : 'Source page URL'}<span>Required</span></label>
            <div className="checker-input-row">
              <div className="checker-url-field"><Icon name="link" className="h-4 w-4" /><input id="check-url" name="url" autoComplete="url" inputMode="url" type="text" maxLength={2048} required placeholder={mode === 'parasite' ? 'https://website.com/article' : 'https://publisher.com/article-with-your-link'} value={url} onChange={e => setUrl(e.target.value)} disabled={running} /></div>
              <button type="submit" className="checker-run" disabled={running || !url.trim()}><Icon name={running ? 'refresh' : 'radar'} className={`h-4 w-4 ${running ? 'animate-spin' : ''}`} />{running ? 'Checking…' : 'Run check'}<span aria-hidden>↗</span></button>
            </div>
            {mode === 'backlink' && <div className="checker-target"><label htmlFor="check-target">Target URL <span>The exact page the backlink should point to</span></label><div className="checker-url-field"><Icon name="out" className="h-4 w-4" /><input id="check-target" type="text" inputMode="url" required maxLength={2048} placeholder="https://your-site.com/target-page" value={targetUrl} onChange={e => setTarget(e.target.value)} disabled={running} /></div><p>We match actual anchor hrefs—not domain mentions—and report anchor text, rel attributes and placement.</p></div>}
            {!url && <div className="checker-example">Try a public page <button type="button" disabled={running} onClick={() => { setUrl('https://example.com'); if (mode === 'backlink') setTarget('https://iana.org/domains/example'); }}>example.com <span>↗</span></button></div>}
            <div className="checker-form-footer">
              <label className="checker-save-check"><input type="checkbox" checked={save} onChange={e => setSave(e.target.checked)} disabled={running} /> Save the completed check to my workspace</label>
              <Link className="checker-muted" href="/login">Sign in to run and save checks →</Link>
            </div>
          </form>
          {running && <div className="checker-progress" role="status" aria-live="polite"><div className="checker-progress-track"><span /></div><div><span>Fetching and analyzing the public page…</span><span className="mono">{elapsed}s</span></div><p>Checking robots.txt, redirects, page content and link attributes. <button type="button" onClick={() => abort.current?.abort()}>Cancel</button></p></div>}
          {error && <div role="alert" className="checker-error"><Icon name="alert" className="h-5 w-5" /><div><strong>Check needs attention</strong><p>{error}</p></div></div>}
        </section>

        <aside className="checker-coverage">
          <div className="checker-aside-heading"><Icon name="layers" className="h-4 w-4" /><span>What this scan checks</span></div>
          {[
            ['Content & spam signals', 'Commercial density and content depth', 'HTML'],
            ['Link quality', 'Anchor hrefs, rel tags and placement', 'LINKS'],
            ['Visibility & indexing', 'Inline-hidden links, noindex, canonical', 'PAGE'],
            ['Infrastructure', 'IP /24 overlap with saved sources', 'DNS'],
          ].map(([title, sub, tag]) => <div className="checker-coverage-item" key={title}><span className="checker-small-check"><Icon name="check" className="h-3 w-3" /></span><div><strong>{title}</strong><small>{sub}</small></div><span className="checker-mini-tag">{tag}</span></div>)}
          <div className="checker-scope-note"><Icon name="eye" className="h-4 w-4" /><p>Evidence, not guesswork. Unknown metrics stay unknown. No simulated Ahrefs data.</p></div>
        </aside>
      </div>

      {!result && !running && <>
        <div className="checker-section-label"><span>YOUR ANALYSIS</span><span>Waiting for a URL</span></div>
        <section className="checker-ready"><div className="checker-radar-art" aria-hidden><i /><i /><i /><Icon name="radar" className="h-9 w-9" /></div><div><h2>Your next decision starts here.</h2><p>Enter a URL above to get a live risk score, a transparent evidence breakdown, and actionable review points.</p><div className="checker-ready-tags"><span>On-page evidence</span><span>Verified links</span><span>Downloadable report</span></div></div><span className="checker-ready-status"><span /> Ready to check</span></section>
        <div className="checker-bottom-grid"><div><span className="checker-step-number">01</span><h3>Paste the page URL</h3><p>Use the exact article or referring page—not only the homepage.</p></div><div><span className="checker-step-number">02</span><h3>Inspect the evidence</h3><p>See what was found, why it matters, and what remains unverified.</p></div><div><span className="checker-step-number">03</span><h3>Keep an audit trail</h3><p>Save checks to edit, compare and revisit. Export the full result as JSON.</p></div></div>
      </>}

      {result && grade && <div ref={output} className="checker-output" aria-live="polite">
        <div className="checker-result-toolbar"><div><span className="checker-complete"><Icon name="check" className="h-3.5 w-3.5" /> CHECK COMPLETE</span><h2>{result.domain}</h2><p>{result.checks.length} evidence checks · {(result.durationMs / 1000).toFixed(1)}s · {new Date(result.checkedAt).toLocaleString()}</p></div><div className="checker-result-actions"><button type="button" className="btn" onClick={download}><Icon name="download" /> Export JSON</button>{result.saved ? <Link className="btn btn-primary" href={result.saved.href}><Icon name="check" /> Open saved audit</Link> : <button type="button" className="btn btn-primary" onClick={saveResult} disabled={saving}>{saving ? 'Saving…' : 'Save audit'}</button>}</div></div>
        <div className="checker-summary-grid">
          <section className="checker-risk-card"><div className="checker-score-ring" style={{ '--risk-color': grade.color } as React.CSSProperties}><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="51" className="checker-ring-track" /><circle cx="60" cy="60" r="51" className="checker-ring-value" strokeDasharray={`${Math.max(1, result.score) * 3.2044} 320.44`} /></svg><div><strong>{result.score.toString().padStart(2, '0')}</strong><span>/ 100</span></div></div><div><span className="checker-score-label">OBSERVED SPAM RISK</span><h3 style={{ color: grade.color }}>{grade.label}</h3><p>{result.summary}</p><span className="checker-limited">Page-level heuristic · limited coverage</span></div></section>
          <div className="checker-quick-metrics">{[
            ['HTTP response', String(result.live.status), 'Live page fetched'],
            ['Visible words', result.live.wordCount.toLocaleString(), 'Static HTML only'],
            ['External links', String(result.live.externalLinks), `${result.live.externalDomains.length} unique hosts`],
            [result.backlink ? 'Target backlink' : 'Review signals', result.backlink ? (result.backlink.found ? 'Found' : 'Not found') : String(result.checks.filter(c => c.status === 'review').length), result.backlink ? `${result.backlink.matches.length} matching hrefs` : 'Inspect findings below'],
          ].map(([label, value, sub]) => <div className="checker-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>)}</div>
        </div>
        {result.backlink && <div className={`checker-link-verification ${result.backlink.found ? 'verified' : 'missing'}`}><Icon name={result.backlink.found ? 'check' : 'alert'} className="h-5 w-5" /><div><strong>{result.backlink.found ? 'Backlink verified in the returned HTML' : 'Backlink not found in the returned HTML'}</strong><p>{result.backlink.targetUrl}</p>{result.backlink.matches.map((l, i) => <small key={i}>“{l.anchor}” · {l.rel} · {l.placement}{l.hidden ? ' · inline-hidden' : ''}</small>)}</div></div>}
        <section className="checker-findings-panel"><div className="checker-result-tabs" role="tablist" aria-label="Result sections">{(['findings', 'links', 'details'] as const).map(t => <button type="button" key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={tab === t ? 'active' : ''}>{t === 'findings' ? 'Evidence & findings' : t === 'links' ? 'Discovered links' : 'Page & network details'}<span>{t === 'findings' ? result.checks.length : t === 'links' ? result.live.totalLinks : '→'}</span></button>)}</div>
          {tab === 'findings' && <div><div className="checker-findings-caption"><p>Each score contribution is shown. Informational findings do not increase risk.</p><label><input type="checkbox" checked={reviewOnly} onChange={e => setReviewOnly(e.target.checked)} /> Review only</label></div>{result.checks.filter(c => !reviewOnly || c.status === 'review').map(c => <div className="checker-finding" key={c.id}><span className={`checker-finding-icon ${c.status}`}><Icon name={c.status === 'pass' ? 'check' : c.status === 'review' ? 'alert' : 'eye'} className="h-4 w-4" /></span><div><h3>{c.title}<span className={`checker-finding-label ${c.status}`}>{c.status === 'pass' ? 'Checked' : c.status === 'review' ? 'Review' : 'Info'}</span></h3><p>{c.detail}</p>{c.evidence && c.evidence.length > 0 && <div className="checker-evidence-tags">{c.evidence.slice(0, 6).map((e, i) => <span key={i}>{e}</span>)}</div>}</div><span className={`checker-points ${c.points ? 'has-points' : ''}`}>{c.points ? `+${c.points}` : '—'}<small>risk pts</small></span></div>)}{reviewOnly && !result.checks.some(c => c.status === 'review') && <p className="checker-no-rows">No review signals in this page scan.</p>}</div>}
          {tab === 'links' && <div className="checker-links-section"><div className="checker-links-search"><input className="field" aria-label="Filter discovered links" placeholder="Filter by anchor or destination…" value={linkQuery} onChange={e => setLinkQuery(e.target.value)} /><span>Showing {displayedLinks.length} / {result.live.totalLinks}{result.live.totalLinks > 200 ? ' (first 200 retained)' : ''}</span></div><div className="scroll-x"><table className="checker-links-table"><thead><tr><th>Anchor text / destination</th><th>Rel</th><th>Placement</th><th>Scope</th></tr></thead><tbody>{displayedLinks.map((l, i) => <tr key={i}><td><strong>{l.anchor}</strong><a href={l.href} target="_blank" rel="noopener noreferrer">{l.href}</a>{l.matchesTarget && <span className="checker-match-tag">Target match</span>}</td><td>{l.rel}</td><td>{l.placement}{l.hidden && <small>Inline-hidden</small>}</td><td>{l.external ? 'External' : 'Internal'}</td></tr>)}</tbody></table>{!displayedLinks.length && <p className="checker-no-rows">No links match this filter.</p>}</div></div>}
          {tab === 'details' && <div className="checker-details-grid"><div><h3>Page metadata</h3>{[['Requested URL', result.url], ['Final URL', result.live.finalUrl], ['Page title', result.live.title ?? 'Not declared'], ['Description', result.live.metaDescription ?? 'Not declared'], ['Canonical', result.page.canonical ?? 'Not declared'], ['Robots directive', result.page.robotsMeta ?? 'Not declared'], ['Language', result.live.lang ?? 'Not declared'], ['CMS signals', result.live.cmsGuess ?? 'Not detected']].map(([k, v]) => <dl key={k}><dt>{k}</dt><dd>{v}</dd></dl>)}</div><div><h3>Network evidence</h3>{[['Resolved IP', result.network.ip], ['IPv4 /24 block', result.network.ipBlock ?? 'Not applicable (IPv6)'], ['Workspace sources compared', String(result.network.comparedSources)], ['Shared block domains', result.network.sharedDomains.join(', ') || 'None observed'], ['DR / organic traffic', 'Unavailable — requires Ahrefs data'], ['Domain ownership / age', 'Not verified'], ['Search indexation', 'Not verified']].map(([k, v]) => <dl key={k}><dt>{k}</dt><dd>{v}</dd></dl>)}<Link className="checker-inline-link" href="/app/integrations">Add Ahrefs data →</Link></div></div>}
        </section>
        <div className="checker-limits"><Icon name="eye" className="h-4 w-4" /><div><h3>What this result does—and doesn’t—tell you</h3><ul>{result.limitations.map(l => <li key={l}>{l}</li>)}</ul></div></div>
      </div>}
      <footer className="checker-footnote"><span>ParasiteCheck · Evidence-first SEO audits</span><span>One page. Real HTTP request. No fabricated metrics.</span></footer>
    </div>
  );
}
