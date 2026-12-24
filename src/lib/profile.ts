export const PROFILE_FIELDS = ['url_from', 'url_to', 'anchor', 'domain_rating_source', 'is_dofollow', 'is_nofollow', 'is_sponsored', 'is_ugc', 'is_lost', 'is_spam', 'first_seen_link'];
export type ProfileLink = { url_from?: string; url_to?: string; anchor?: string; domain_rating_source?: number; is_dofollow?: boolean; is_nofollow?: boolean; is_sponsored?: boolean; is_ugc?: boolean; is_lost?: boolean; is_spam?: boolean; first_seen_link?: string };
export function normalizeDomain(input: string): string {
  const value = input.trim();
  const url = new URL(value.includes('://') ? value : `https://${value}`);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port || !url.hostname.includes('.') || !/^[a-z0-9.-]+$/i.test(url.hostname)) throw new Error('Enter a valid domain.');
  return url.hostname.toLowerCase().replace(/\.$/, '');
}
export function parseProfile(raw: unknown, domain: string): ProfileLink[] {
  let result: unknown = raw;
  for (let i = 0; i < 5; i++) {
    if (typeof result === 'string') { result = JSON.parse(result); continue; }
    if (result && typeof result === 'object' && !Array.isArray(result)) {
      const obj = result as Record<string, unknown>;
      if (Array.isArray(obj.backlinks)) { result = obj.backlinks; break; }
      if (Array.isArray(obj.content)) { const item = obj.content.find((x: { type?: string; text?: string }) => x.type === 'text' && x.text); result = item?.text; continue; }
      if (obj.data || obj.result || obj.structuredContent) { result = obj.data || obj.result || obj.structuredContent; continue; }
    }
    break;
  }
  if (!Array.isArray(result)) throw new Error('No backlinks array found. Paste the complete Ahrefs backlink tool result.');
  if (result.length > 5000) throw new Error('Import is limited to 5,000 rows.');
  return result.map((row: unknown) => {
    if (!row || typeof row !== 'object') throw new Error('Invalid backlink row.');
    const link = row as ProfileLink;
    let target: URL; let source: URL;
    try { target = new URL(String(link.url_to)); source = new URL(String(link.url_from)); } catch { throw new Error('Each backlink must contain valid url_from and url_to values.'); }
    if (!['http:', 'https:'].includes(source.protocol) || !['http:', 'https:'].includes(target.protocol) || (target.hostname !== domain && !target.hostname.endsWith(`.${domain}`))) throw new Error('A backlink target does not match the selected domain. Check the import and domain.');
    return link;
  });
}
