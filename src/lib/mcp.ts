/* Ahrefs official MCP is configured in supported AI clients, not called by this app.
 * Programmatic live sync uses the public v3 API. Agent results can also be imported.
 * Reference: https://docs.ahrefs.com/en/mcp/docs/introduction */
export const AHREFS_MCP_DEFAULT_URL = 'https://api.ahrefs.com/mcp/mcp';
export const AHREFS_API_URL = 'https://api.ahrefs.com/v3/batch-analysis/batch-analysis';
export const AHREFS_FIELDS = ['url', 'domain_rating', 'url_rating', 'refdomains', 'org_traffic', 'ip'];
export type AhrefsMetrics = { dr?: number; ur?: number; refdomains?: number; traffic?: number; ip?: string };

export function buildToolPlan(target: string) {
  return [{ tool: 'batch-analysis', purpose: 'Run in a supported Ahrefs MCP client, then import the returned metrics for this domain.', args: { select: AHREFS_FIELDS, targets: [{ url: target, mode: 'subdomains', protocol: 'both' }] } }];
}

export function extractMetrics(raw: unknown, target?: string): AhrefsMetrics {
  const candidates: Record<string, unknown>[] = [];
  const visit = (v: unknown, depth = 0) => {
    if (!v || typeof v !== 'object' || depth > 12) return;
    if (Array.isArray(v)) { v.slice(0, 100).forEach(item => visit(item, depth + 1)); return; }
    const o = v as Record<string, unknown>;
    if (['domain_rating', 'url_rating', 'org_traffic', 'refdomains', 'dr'].some(k => k in o)) candidates.push(o);
    if (o.type === 'text' && typeof o.text === 'string') { try { visit(JSON.parse(o.text), depth + 1); } catch { /* not JSON */ } }
    Object.values(o).forEach(x => visit(x, depth + 1));
  };
  visit(raw);
  const host = (s: unknown) => { try { return new URL(String(s).includes('://') ? String(s) : `https://${s}`).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const matching = target ? candidates.filter(o => o.url && host(o.url) === host(target)) : candidates;
  const row = matching[0] ?? (candidates.length === 1 && (!candidates[0].url || !target || host(candidates[0].url) === host(target)) ? candidates[0] : null);
  if (!row) throw new Error('No matching Ahrefs metric row found. Import the JSON result for the selected domain.');
  const output: AhrefsMetrics = {};
  const map = { dr: ['domain_rating', 'dr'], ur: ['url_rating', 'ur'], refdomains: ['refdomains'], traffic: ['org_traffic', 'traffic'] } as const;
  for (const [field, aliases] of Object.entries(map)) {
    const rawValue = aliases.map(k => row[k]).find(x => x !== undefined && x !== null);
    if (rawValue === undefined) continue;
    const value = Number(rawValue);
    if (!Number.isFinite(value) || value < 0 || (['dr','ur'].includes(field) && value > 100)) throw new Error(`Invalid ${field} in the imported metrics.`);
    output[field as keyof Omit<AhrefsMetrics, 'ip'>] = value;
  }
  if (typeof row.ip === 'string' && /^[0-9a-f:.]+$/i.test(row.ip)) output.ip = row.ip;
  if (!Object.keys(output).length) throw new Error('The response did not contain usable Ahrefs metrics. Existing data was not changed.');
  return output;
}

export async function fetchAhrefsMetrics(token: string, domain: string): Promise<AhrefsMetrics> {
  const res = await fetch(AHREFS_API_URL, { method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(buildToolPlan(domain)[0].args) });
  if (!res.ok) throw new Error(`Ahrefs API returned HTTP ${res.status}. Check API-key permissions and plan credits. Existing data has not been replaced.`);
  const text = await res.text();
  if (text.length > 1_000_000) throw new Error('Ahrefs response exceeded the safe import size.');
  return extractMetrics(JSON.parse(text), domain);
}
