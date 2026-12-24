import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { mcpConnections } from '@/db/schema';
import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { openToken } from '@/lib/secrets';
import { normalizeDomain } from '@/lib/profile';
export const dynamic='force-dynamic';
export async function POST(req:Request) {
 const auth=await requireApiUser(); if('error' in auth)return auth.error;
 const body=await readJson(req); let domain:string;try{domain=normalizeDomain(String(body.domain||''));}catch{return bad('Enter a valid domain.');}
 const [c]=await db.select().from(mcpConnections).where(and(eq(mcpConnections.userId,auth.user.id),eq(mcpConnections.vendor,'ahrefs_api'),eq(mcpConnections.enabled,true))).orderBy(desc(mcpConnections.id)).limit(1);
 if(!c?.authToken)return bad('Connect an Ahrefs API v3 key, or import results from an Ahrefs MCP client.',409);
 try {
  const url=new URL('https://api.ahrefs.com/v3/site-explorer/outlinks-stats'); url.search=new URLSearchParams({target:domain,mode:'subdomains',protocol:'both',output:'json'}).toString();
  const response=await fetch(url,{headers:{authorization:`Bearer ${openToken(c.authToken)}`,accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(25000)});
  if(!response.ok)return bad(`Ahrefs returned HTTP ${response.status}. Check your API permissions and units.`,502);
  const text=await response.text();if(text.length>500000)return bad('Ahrefs response exceeded the size limit.',502);const data=JSON.parse(text);if(!data.metrics || typeof data.metrics!=='object')return bad('Ahrefs did not return outbound statistics.',502);
  return ok({domain,metrics:data.metrics});
 }catch{return bad('Could not retrieve outbound statistics from Ahrefs.',502);}
}
