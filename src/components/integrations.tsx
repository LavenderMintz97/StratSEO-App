"use client";
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ConnView } from '@/lib/client';
import { AHREFS_MCP_DEFAULT_URL, buildToolPlan } from '@/lib/mcp';
import { Chip, Icon, Panel } from './ui';

type RecordOption = { id: number; entity: 'parasite' | 'backlink'; label: string; domain: string };
export function ConnectionManager({ connections, records, envConfigured }: { connections: ConnView[]; records: RecordOption[]; envConfigured: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: 'Ahrefs API connection', authToken: '' });
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [selected, setSelected] = useState(records[0] ? `${records[0].entity}:${records[0].id}` : '');
  const [json, setJson] = useState('');
  const [copied, setCopied] = useState(false);
  const record = records.find(r => `${r.entity}:${r.id}` === selected);
  const plan = buildToolPlan(record?.domain ?? 'example.com')[0];

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy('save'); setMessage(null);
    try {
      await api(editing ? `/api/mcp/${editing}` : '/api/mcp', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(form) });
      setEditing(null); setForm({ name: 'Ahrefs API connection', authToken: '' });
      setMessage({ error: false, text: 'Connection saved. Credentials are encrypted server-side and excluded from browser responses.' }); router.refresh();
    } catch (err) { setMessage({ error: true, text: err instanceof Error ? err.message : 'Could not save connection.' }); }
    finally { setBusy(null); }
  }
  async function action(id: number, kind: 'test' | 'toggle' | 'delete') {
    if (kind === 'delete' && !window.confirm('Delete this connection and its stored API key?')) return;
    setBusy(`${kind}:${id}`); setMessage(null);
    try {
      const c = connections.find(c => c.id === id)!;
      await api(`/api/mcp/${id}`, { method: kind === 'delete' ? 'DELETE' : kind === 'toggle' ? 'PATCH' : 'POST', ...(kind === 'toggle' ? { body: JSON.stringify({ enabled: !c.enabled }) } : {}) });
      setMessage({ error: false, text: kind === 'test' ? 'API connection verified with a live domain-metrics request.' : kind === 'delete' ? 'Connection deleted.' : 'Connection updated.' }); router.refresh();
    } catch (err) { setMessage({ error: true, text: err instanceof Error ? err.message : 'Request failed.' }); }
    finally { setBusy(null); }
  }
  async function importMetrics(e: React.FormEvent) {
    e.preventDefault(); if (!record) return;
    setBusy('import'); setMessage(null);
    try {
      const metrics = JSON.parse(json);
      await api('/api/mcp/sync', { method: 'POST', body: JSON.stringify({ entity: record.entity, id: record.id, metrics }) });
      setMessage({ error: false, text: 'Metrics imported and the saved record re-scored. Source is marked ahrefs-import.' }); setJson(''); router.refresh();
    } catch (err) { setMessage({ error: true, text: err instanceof Error ? err.message : 'Import failed. Paste valid single-domain JSON.' }); }
    finally { setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(JSON.stringify({ name: plan.tool, arguments: plan.args }, null, 2)); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setMessage({ error: true, text: 'Clipboard unavailable. Select and copy the request below.' }); }
  }

  return <div className="space-y-5">
    {message && <div role="status" className={`rounded-lg border px-4 py-3 text-sm ${message.error ? 'tone-toxic' : 'tone-mint'}`}>{message.text}</div>}
    <Panel title="Live Ahrefs API sync" subtitle="Optional. The website checker works without an Ahrefs subscription." right={<Chip tone={envConfigured || connections.some(c => c.enabled && c.hasToken) ? 'mint' : 'mute'}>{envConfigured ? 'Environment key configured' : 'API v3'}</Chip>}>
      <p className="mb-4 text-xs leading-6 text-mute">Programmatic sync uses the official Ahrefs public API. An API v3 key and sufficient account credits are required. MCP-scoped keys are not interchangeable with API keys. No API calls are made just by viewing this page.</p>
      <form onSubmit={save} className="space-y-3"><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs text-mute">Connection name<input className="field mt-2" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label className="block text-xs text-mute">{editing ? 'Replace API key (optional)' : 'API v3 key'}<input className="field mt-2" type="password" autoComplete="off" required={!editing} value={form.authToken} onChange={e => setForm({ ...form, authToken: e.target.value })} placeholder="Stored encrypted; never returned to the browser" /></label></div><div className="flex items-center gap-2"><button className="btn btn-primary" disabled={busy !== null}>{busy === 'save' ? 'Saving…' : editing ? 'Update connection' : 'Save connection'}</button>{editing && <button className="btn" type="button" onClick={() => { setEditing(null); setForm({ name: 'Ahrefs API connection', authToken: '' }); }}>Cancel edit</button>}</div></form>
      <div className="mt-5 space-y-3">{connections.map(c => <div key={c.id} className="panel-flat p-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="mb-1 text-sm text-fog">{c.name}</h3><div className="flex flex-wrap gap-2"><Chip tone={c.enabled ? 'mint' : 'mute'}>{c.enabled ? 'Enabled' : 'Disabled'}</Chip><Chip tone={c.lastStatus === 'error' ? 'toxic' : 'mute'}>{c.lastStatus}</Chip><span className="mono text-xs text-dim">Key: {c.hasToken ? '••••••••' : 'not set'}</span></div></div><div className="flex flex-wrap gap-2"><button className="btn text-xs" disabled={busy !== null} onClick={() => action(c.id, 'test')}>{busy === `test:${c.id}` ? 'Testing…' : 'Test API · uses credits'}</button><button className="btn text-xs" onClick={() => { setEditing(c.id); setForm({ name: c.name, authToken: '' }); }}>Edit</button><button className="btn text-xs" disabled={busy !== null} onClick={() => action(c.id, 'toggle')}>{c.enabled ? 'Disable' : 'Enable'}</button><button className="btn btn-danger text-xs" disabled={busy !== null} aria-label={`Delete ${c.name}`} onClick={() => action(c.id, 'delete')}><Icon name="trash" /></button></div></div>{c.lastError && <p className="mt-3 text-xs text-toxic">{c.lastError}</p>}</div>)}</div>
    </Panel>
    <Panel title="Ahrefs MCP → import results" subtitle="Use the official MCP server in a supported client, then bring its JSON into your audit.">
      <div className="panel-flat mb-5 p-4 text-xs leading-6 text-mute"><p>Connect <span className="mono text-cyan">{AHREFS_MCP_DEFAULT_URL}</span> in a supported AI client such as Claude. Run the batch-analysis request below, then paste the returned JSON. This application does not call the hosted MCP endpoint through a standalone bridge.</p><a className="link" href="https://docs.ahrefs.com/en/mcp/docs/introduction" target="_blank" rel="noreferrer">Official Ahrefs MCP setup & requirements ↗</a></div>
      {records.length ? <form onSubmit={importMetrics} className="space-y-4"><label className="block text-xs text-mute">Saved audit to enrich<select className="field mt-2" value={selected} onChange={e => setSelected(e.target.value)}>{records.map(r => <option key={`${r.entity}:${r.id}`} value={`${r.entity}:${r.id}`}>{r.entity === 'parasite' ? 'Publisher' : 'Backlink'} · {r.label}</option>)}</select></label><div><div className="mb-2 flex items-center justify-between"><span className="label">Request for your MCP client</span><button className="btn !py-1.5 text-xs" type="button" onClick={copy}>{copied ? 'Copied' : 'Copy request'}</button></div><pre className="mono overflow-x-auto rounded-lg border border-line bg-ink-950 p-3 text-[10px] leading-5 text-cyan">{JSON.stringify({ name: plan.tool, arguments: plan.args }, null, 2)}</pre></div><label className="block text-xs text-mute">Returned JSON<textarea className="field mono mt-2 !min-h-36 !text-xs" required maxLength={500000} value={json} onChange={e => setJson(e.target.value)} placeholder="Paste the actual Ahrefs result for this domain. No example metrics are prefilled." /></label><button className="btn btn-primary" disabled={busy !== null}>{busy === 'import' ? 'Importing…' : 'Import metrics & re-score'}</button><p className="text-xs leading-5 text-dim">Supported fields: domain_rating, url_rating, refdomains, org_traffic and ip. Ahrefs does not supply the old “Spam Score /30” field; ParasiteCheck calculates its own heuristic risk score.</p></form> : <p className="text-sm text-mute">Run and save a website check first. Your saved publishers and backlinks will appear here for metric imports.</p>}
    </Panel>
  </div>;
}
