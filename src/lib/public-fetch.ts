import { lookup } from "node:dns/promises";
import type { IncomingHttpHeaders } from "node:http";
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

/** Validate every redirect and use Workers fetch, whose deployed runtime blocks private IP targets. */
export async function fetchPublicPage(input:string,options:{timeoutMs?:number;maxBytes?:number;maxRedirects?:number;beforeRequest?:(url:URL)=>Promise<void>}={}):Promise<PublicPage>{
 const deadline=Date.now()+(options.timeoutMs??18000),maxBytes=options.maxBytes??2_000_000,maxRedirects=options.maxRedirects??4;let url=normalizePublicUrl(input);
 for(let redirects=0;redirects<=maxRedirects;redirects++){
  if(options.beforeRequest)await options.beforeRequest(url);const resolved=await resolvePublicHost(url.hostname);const remaining=deadline-Date.now();if(remaining<=0)throw new Error('The website took too long to respond.');
  const response=await fetch(url.href,{redirect:'manual',headers:{'user-agent':'ParasiteCheck/2.0 (SEO audit; robots-aware)',accept:'text/html,application/xhtml+xml,text/plain;q=0.8'},signal:AbortSignal.timeout(remaining)});
  if(response.status>=300&&response.status<400&&response.headers.has('location')){if(redirects>=maxRedirects)throw new Error('Too many redirects.');url=normalizePublicUrl(new URL(response.headers.get('location')!,url).href);continue;}
  const declared=Number(response.headers.get('content-length'));if(Number.isFinite(declared)&&declared>maxBytes)throw new Error('Response exceeds the scan size limit.');
  const reader=response.body?.getReader();const chunks:Uint8Array[]=[];let bytes=0;if(reader){try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>maxBytes){await reader.cancel();throw new Error('Response exceeds the scan size limit.');}chunks.push(value);}}finally{reader.releaseLock();}}
  const data=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}const headers:IncomingHttpHeaders={};response.headers.forEach((v,k)=>{headers[k]=v;});const charset=/charset=["']?([^\s;"']+)/i.exec(response.headers.get('content-type')??'')?.[1]??'utf-8';let body:string;try{body=new TextDecoder(charset).decode(data);}catch{body=new TextDecoder().decode(data);}
  return {body,status:response.status,headers,finalUrl:url.href,ip:resolved.address,redirects,bytes};
 }throw new Error('No usable response after redirects.');
}
