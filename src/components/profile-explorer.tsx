'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/client';
import { normalizeDomain, parseProfile, PROFILE_FIELDS, type ProfileLink } from '@/lib/profile';
import { Icon } from './ui';

export function ProfileExplorer() {
  const [domain, setDomain] = useState('');
  const [input, setInput] = useState('');
  const [links, setLinks] = useState<ProfileLink[] | null>(null);
  const [current, setCurrent] = useState('');
  const [source, setSource] = useState('');
  const [observedAt, setObservedAt] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  let target = 'example.com'; try { target = normalizeDomain(domain); } catch { /* example request */ }
  const request = { name: 'site-explorer-all-backlinks', arguments: { target, mode: 'subdomains', protocol: 'both', history: 'live', aggregation: 'similar_links', limit: 100, select: PROFILE_FIELDS } };
  function apply(raw: unknown, label: string, checkedDomain: string) { const rows = parseProfile(raw, checkedDomain); setLinks(rows); setCurrent(checkedDomain); setSource(label); setObservedAt(new Date().toISOString()); setQuery(''); setOnlyFlagged(false); }
  async function retrieve(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try { const d = normalizeDomain(domain); const result = await api<{ backlinks: ProfileLink[] }>('/api/ahrefs/profile', { method: 'POST', body: JSON.stringify({ domain: d }) }); apply(result.backlinks, 'Ahrefs API v3 · live', d); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to fetch backlinks.'); } finally { setBusy(false); }
  }
  function importResult() {
    setError(''); try { if (input.length > 2_000_000) throw new Error('Import exceeds the 2 MB limit.'); const d = normalizeDomain(domain); apply(JSON.parse(input), 'Ahrefs MCP · imported', d); }
    catch (err) { setError(err instanceof Error ? err.message : 'Import failed.'); }
  }
  async function copy() { try { await navigator.clipboard.writeText(JSON.stringify(request, null, 2)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError('Clipboard unavailable. Copy the request shown below.'); } }
  const rows = links ?? [];
  const hosts = new Set(rows.map(x => { try { return new URL(String(x.url_from)).hostname; } catch { return ''; } }).filter(Boolean));
  const flagged = rows.filter(x => x.is_spam === true || x.is_lost === true);
  const dofollow = rows.filter(x => x.is_dofollow === true);
  const filtered = rows.filter(x => (!onlyFlagged || x.is_spam === true || x.is_lost === true) && `${x.url_from} ${x.url_to} ${x.anchor ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="space-y-6">
    <section className="panel profile-hero p-6 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-5"><div><p className="label !text-mint">LINK INTELLIGENCE / 01</p><h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight sm:text-4xl">A clearer view of your backlinks.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-mute">Explore a domain’s referring pages, uncover signals worth reviewing, and build a more confident SEO strategy.</p></div><Link href="/app/integrations" className="btn"><Icon name="plug" className="h-4 w-4" /> Data sources</Link></div>
      <form onSubmit={retrieve} className="mt-7 flex max-w-3xl flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="profile-domain">Domain to analyze</label><input id="profile-domain" className="field !bg-ink-950" placeholder="Enter a domain, e.g. example.com" value={domain} onChange={e => setDomain(e.target.value)} required /><button className="btn btn-primary !px-6" disabled={busy}>{busy ? 'Retrieving…' : 'Analyze with Ahrefs API'} <span aria-hidden>↗</span></button></form><p className="mt-3 text-xs text-mute">Live API requests use your configured Ahrefs API key and may consume units. Up to 100 similar-link groups are requested.</p>
    </section>
    {error && <div role="alert" className="rounded-lg border px-4 py-3 text-sm tone-toxic">{error}</div>}
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <section className="panel p-5 sm:p-6"><div className="flex items-start justify-between gap-3"><div><p className="label">CONNECTED RESEARCH</p><h2 className="mt-2 text-lg font-semibold">Bring in an Ahrefs MCP result</h2><p className="mt-2 text-sm leading-6 text-mute">Run this request in your Ahrefs-connected AI client. Paste its JSON response to analyze the returned backlinks here.</p></div><span className="chip tone-mint">MCP</span></div><div className="mt-4 flex justify-between gap-3"><span className="label">Request · {target}</span><button type="button" className="text-xs text-mint" onClick={copy}>{copied ? 'Copied' : 'Copy request'}</button></div><pre className="mono mt-2 max-h-40 overflow-auto rounded-lg border border-line bg-ink-950 p-3 text-[10px] leading-5 text-mute">{JSON.stringify(request, null, 2)}</pre><label htmlFor="profile-json" className="mt-4 block text-xs text-mute">Ahrefs MCP response JSON</label><textarea id="profile-json" className="field mono mt-2 !min-h-28 !text-xs" placeholder={'Paste the result containing a backlinks array…'} value={input} onChange={e => setInput(e.target.value)} /><button type="button" className="btn mt-3" onClick={importResult}>Analyze imported results →</button><p className="mt-3 text-xs leading-5 text-dim">Imports are user-supplied and their origin cannot be independently verified. Include url_from and url_to in each row.</p></section>
      <aside className="panel p-5 sm:p-6"><p className="label">THE STRATEGIST’S WORKFLOW</p><h2 className="mt-2 text-lg font-semibold">From signals to action</h2><ol className="mt-5 space-y-5 text-sm"><li><span className="mono mr-3 text-mint">01</span> Select your client’s domain<p className="ml-8 mt-1 text-xs leading-5 text-mute">Include subdomains to get a broader view of the profile.</p></li><li><span className="mono mr-3 text-mint">02</span> Review the evidence<p className="ml-8 mt-1 text-xs leading-5 text-mute">Check referring pages, anchors, link attributes and Ahrefs flags.</p></li><li><span className="mono mr-3 text-mint">03</span> Validate before acting<p className="ml-8 mt-1 text-xs leading-5 text-mute">Investigate suspicious links in context. A flag alone does not prove manipulation.</p></li></ol><Link className="btn mt-6 w-full" href="/app/checker">Inspect a referring page →</Link></aside>
    </div>
    {links !== null && <section className="space-y-4" aria-live="polite"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="label">PROFILE OVERVIEW</p><h2 className="mt-1 text-2xl font-semibold">{current}</h2><p className="mt-1 text-xs text-mute">{source} · {source.includes("imported") ? "Imported" : "Retrieved"} {observedAt ? new Date(observedAt).toLocaleString() : "—"} · {rows.length} returned rows · grouped sample, not the complete backlink profile</p></div></div><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Returned links', rows.length], ['Referring hosts', hosts.size], ['Dofollow', dofollow.length], ['Flagged / lost', flagged.length]].map(([label, value]) => <div className="panel p-4" key={label}><p className="text-xs text-mute">{label}</p><p className="mt-3 text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-dim">In returned sample</p></div>)}</div><div className="panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 p-5"><div><h3 className="font-semibold">Referring pages</h3><p className="mt-1 text-xs text-mute">Review source pages and attributes supplied by Ahrefs.</p></div><div className="flex flex-wrap items-center gap-3"><input className="field !w-48 !text-xs" aria-label="Search links" placeholder="Search links or anchors" value={query} onChange={e => setQuery(e.target.value)} /><label className="flex items-center gap-2 text-xs text-mute"><input type="checkbox" checked={onlyFlagged} onChange={e => setOnlyFlagged(e.target.checked)} /> Flagged / lost</label></div></div><div className="overflow-x-auto"><table className="profile-table w-full min-w-[700px]"><thead><tr><th>Referring page</th><th>Anchor</th><th>DR</th><th>Attributes</th><th>Target</th></tr></thead><tbody>{filtered.map((link, i) => <tr key={`${link.url_from}-${i}`}><td><a href={link.url_from} target="_blank" rel="noreferrer noopener">{link.url_from}</a></td><td>{link.anchor || '—'}</td><td>{link.domain_rating_source ?? '—'}</td><td>{[link.is_dofollow && 'dofollow', link.is_nofollow && 'nofollow', link.is_sponsored && 'sponsored', link.is_ugc && 'UGC', link.is_spam && 'spam flag', link.is_lost && 'lost'].filter(Boolean).join(', ') || '—'}</td><td><a href={link.url_to} target="_blank" rel="noreferrer noopener">{link.url_to}</a></td></tr>)}</tbody></table>{!filtered.length && <p className="p-6 text-sm text-mute">No links to show for this selection.</p>}</div></div></section>}
  </div>;
}
