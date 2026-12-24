import { lookup } from "node:dns/promises";
import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { request as httpsRequest } from "node:https";
import { gunzipSync, inflateSync, brotliDecompressSync } from "node:zlib";
import ipaddr from "ipaddr.js";

export function normalizePublicUrl(input: string): URL {
  const text = input.trim();
  if (!text || text.length > 2048 || /\s/.test(text)) throw new Error("Enter a valid public website URL, such as https://example.com.");
  let url: URL;
  try { url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`); }
  catch { throw new Error("That URL is not valid. Enter a domain or a full HTTPS URL."); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error("Only public HTTP and HTTPS URLs without credentials can be checked.");
  if (url.port && !['80', '443'].includes(url.port)) throw new Error("Only standard website ports (80 and 443) are supported.");
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host.includes('.') && !host.includes(':')) throw new Error("Enter a public domain with a valid extension.");
  if (/(^|\.)(localhost|local|internal|lan|test|invalid|onion)$/.test(host)) throw new Error("Local and internal destinations cannot be scanned.");
  if (ipaddr.isValid(host) && ipaddr.parse(host).range() !== 'unicast') throw new Error("Private, reserved and local IP addresses cannot be scanned.");
  url.hash = '';
  return url;
}

export async function resolvePublicHost(host: string) {
  const clean = host.replace(/^\[|\]$/g, '');
  let timer: ReturnType<typeof setTimeout>;
  const addresses = await Promise.race([
    lookup(clean, { all: true, verbatim: true }),
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("DNS lookup timed out.")), 4000); }),
  ]).finally(() => clearTimeout(timer!));
  if (!addresses.length || addresses.some((a) => ipaddr.parse(a.address).range() !== 'unicast')) throw new Error("The domain resolves to a private or reserved address and cannot be scanned.");
  return addresses.find((a) => a.family === 4) ?? addresses[0];
}

export type PublicPage = { body: string; status: number; headers: IncomingHttpHeaders; finalUrl: string; ip: string; redirects: number; bytes: number };

/** DNS is validated and pinned to the socket; every redirect is independently checked. */
export async function fetchPublicPage(input: string, options: { timeoutMs?: number; maxBytes?: number; maxRedirects?: number; beforeRequest?: (url: URL) => Promise<void> } = {}): Promise<PublicPage> {
  const deadline = Date.now() + (options.timeoutMs ?? 18000);
  const maxBytes = options.maxBytes ?? 2_000_000;
  const maxRedirects = options.maxRedirects ?? 4;
  let url = normalizePublicUrl(input);
  for (let redirects = 0; redirects <= maxRedirects; redirects++) {
    if (options.beforeRequest) await options.beforeRequest(url);
    const resolved = await resolvePublicHost(url.hostname);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error("The website took too long to respond. Try a specific page or try again later.");
    const response = await new Promise<{ body: Buffer; status: number; headers: IncomingHttpHeaders }>((resolve, reject) => {
      const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
      const req = request(url, {
        family: resolved.family,
        lookup: (_host, _opts, callback) => callback(null, resolved.address, resolved.family),
        headers: { 'user-agent': 'ParasiteCheck/2.0 (SEO audit; robots-aware)', accept: 'text/html,application/xhtml+xml,text/plain;q=0.8', 'accept-encoding': 'identity' },
      }, (res) => {
        const chunks: Buffer[] = [];
        let bytes = 0;
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > maxBytes) { req.destroy(new Error(`Response exceeds the ${Math.round(maxBytes / 1000)} KB scan limit.`)); return; }
          chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('aborted', () => reject(new Error('The website interrupted the response.')));
        res.on('end', () => { clearTimeout(timer); resolve({ body: Buffer.concat(chunks), status: res.statusCode ?? 0, headers: res.headers }); });
      });
      const timer = setTimeout(() => req.destroy(new Error('The website did not respond within the scan time limit.')), remaining);
      req.on('error', (error) => { clearTimeout(timer); reject(error); });
      req.end();
    });
    if (response.status >= 300 && response.status < 400 && response.headers.location) {
      if (redirects >= maxRedirects) throw new Error('Too many redirects. Try the final page URL instead.');
      url = normalizePublicUrl(new URL(response.headers.location, url).href);
      continue;
    }
    let data = response.body;
    const encoding = response.headers['content-encoding'];
    if (encoding === 'gzip') data = gunzipSync(data, { maxOutputLength: maxBytes });
    else if (encoding === 'deflate') data = inflateSync(data, { maxOutputLength: maxBytes });
    else if (encoding === 'br') data = brotliDecompressSync(data, { maxOutputLength: maxBytes });
    const charset = /charset=["']?([^\s;"']+)/i.exec(response.headers['content-type'] ?? '')?.[1] ?? 'utf-8';
    let body: string;
    try { body = new TextDecoder(charset).decode(data); } catch { body = data.toString('utf8'); }
    return { body, status: response.status, headers: response.headers, finalUrl: url.href, ip: resolved.address, redirects, bytes: data.length };
  }
  throw new Error('No usable response after redirects.');
}
