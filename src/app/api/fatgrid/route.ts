import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { mcpConnections } from '@/db/schema';
import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { openToken, sealToken } from '@/lib/secrets';
import { normalizeDomain } from '@/lib/profile';
export const dynamic = 'force-dynamic';
const endpoint = 'https://api.fatgrid.com/api/public/search-domains';
async function connection(userId: number) { return (await db.select().from(mcpConnections).where(and(eq(mcpConnections.userId, userId), eq(mcpConnections.vendor, 'fatgrid'), eq(mcpConnections.enabled, true))).orderBy(desc(mcpConnections.id)).limit(1))[0]; }
export async function GET() { const auth = await requireApiUser(); if ('error' in auth) return auth.error; return ok({ connected: Boolean((await connection(auth.user.id))?.authToken) }); }
export async function PUT(req: Request) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const body = await readJson(req); const key = typeof body.key === 'string' ? body.key.trim() : '';
  if (!/^glp_[a-zA-Z0-9_-]{8,200}$/.test(key)) return bad('Enter a valid FatGrid API key beginning with glp_.');
  try { const token = sealToken(key); await db.transaction(async tx => { await tx.delete(mcpConnections).where(and(eq(mcpConnections.userId, auth.user.id), eq(mcpConnections.vendor, 'fatgrid'))); await tx.insert(mcpConnections).values({ userId: auth.user.id, vendor:'fatgrid', name:'FatGrid', baseUrl:endpoint, transport:'https_api', authToken:token, enabled:true }); }); return ok({ connected:true }); }
  catch { return bad('Could not save the FatGrid key. Ensure AUTH_SECRET is configured.', 500); }
}
export async function DELETE() { const auth=await requireApiUser(); if ('error' in auth) return auth.error; await db.delete(mcpConnections).where(and(eq(mcpConnections.userId,auth.user.id),eq(mcpConnections.vendor,'fatgrid'))); return ok({connected:false}); }
export async function POST(req: Request) {
  const auth=await requireApiUser(); if ('error' in auth) return auth.error;
  const body=await readJson(req); let domain: string; try { domain=normalizeDomain(String(body.domain || '')).replace(/^www\./,''); } catch { return bad('Enter a valid publisher domain.'); }
  const c=await connection(auth.user.id); if(!c?.authToken) return bad('Connect your FatGrid API key before looking up prices.',409);
  try {
    const response=await fetch(endpoint,{method:'POST',headers:{'x-api-key':openToken(c.authToken),'content-type':'application/json',accept:'application/json'},body:JSON.stringify({search:domain}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
    if(!response.ok) return bad(`FatGrid returned HTTP ${response.status}. Check your key, plan and unit balance.`,502);
    const raw=await response.text(); if(raw.length>2_000_000) return bad('FatGrid response exceeded the size limit.',502);
    const data=JSON.parse(raw); if (!data || !Array.isArray(data.items)) return bad('FatGrid returned an unexpected response.',502);
    const items=data.items.filter((item: {url?: unknown})=>{try{return normalizeDomain(String(item.url)).replace(/^www\./,'')===domain;}catch{return false;}}).map((item: {url?:unknown;type?:unknown;bestPrice?:unknown;currency?:unknown;resources?:unknown})=>({url:item.url,type:item.type,bestPrice:item.bestPrice,currency:item.currency,resources:Array.isArray(item.resources)?item.resources.map((r: {resource?:unknown;type?:unknown;price?:unknown;sellPrice?:unknown;currency?:unknown;priceUpdatedAt?:unknown;source?:unknown;nichePrices?:unknown})=>({resource:r.resource,type:r.type,price:r.price,sellPrice:r.sellPrice,currency:r.currency,priceUpdatedAt:r.priceUpdatedAt,source: typeof r.source === 'string' && /^https?:\/\//i.test(r.source) ? r.source : null,nichePrices:Array.isArray(r.nichePrices) ? r.nichePrices.map((n:{niche?:unknown;price?:unknown;sellPrice?:unknown;currency?:unknown})=>({niche:n.niche,price:n.price,sellPrice:n.sellPrice,currency:n.currency})) : []})):[]}));
    return ok({domain,items,checkedAt:new Date().toISOString(),notFound:items.length===0});
  } catch { return bad('Could not retrieve FatGrid prices. Check the connection and try again.',502); }
}
