import { env } from 'cloudflare:workers';
import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { backlinks, checkerResults, parasiteTargets } from '@/db/schema';
import { compareObservation, type Observation } from './monitoring';
import type { CheckerResult } from './checker-types';

export async function allowCheck(key:string,max=15) {
 const now=Date.now(), expires=now+10*60_000;
 const rows=await db.all<{attempts:number}>(sql`INSERT INTO auth_attempts (key,attempts,expires_at) VALUES (${key},1,${expires}) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN expires_at < ${now} THEN 1 ELSE attempts+1 END, expires_at=CASE WHEN expires_at < ${now} THEN ${expires} ELSE expires_at END RETURNING attempts`);
 return Number(rows[0]?.attempts)<=max;
}
export async function rememberCheck(result:CheckerResult,userId:number){await db.insert(checkerResults).values({id:result.id,userId,result,expiresAt:new Date(Date.now()+30*60_000)});}
export async function saveCachedCheck(id:string,userId:number){
 const [row]=await db.select().from(checkerResults).where(and(eq(checkerResults.id,id),eq(checkerResults.userId,userId),gt(checkerResults.expiresAt,new Date()))).limit(1);
 if(!row)return null;const result=row.result as CheckerResult;if(result.saved)return result.saved;
 await persistCheckedResult(result,userId,id);
 const [after]=await db.select().from(checkerResults).where(and(eq(checkerResults.id,id),eq(checkerResults.userId,userId))).limit(1);
 return (after?.result as CheckerResult|undefined)?.saved??null;
}
export async function saveCheckedResult(result:CheckerResult,userId:number):Promise<NonNullable<CheckerResult['saved']>>{return persistCheckedResult(result,userId);}

type SqlValue=string|number|null;
/** Each D1 batch commits the entity, audit log and cached result atomically. */
async function persistCheckedResult(result:CheckerResult,userId:number,cachedId?:string):Promise<NonNullable<CheckerResult['saved']>>{
 const factors=result.checks.map(c=>({key:c.id,label:c.title,impact:c.points>0?100:0,weight:c.points,points:c.points,detail:c.detail,severity:c.status==='review'?'medium':c.status==='pass'?'low':'info'}));
 const recommendations=result.checks.filter(c=>c.status==='review').map(c=>c.detail);
 if(!recommendations.length)recommendations.push('No elevated on-page signals observed. Validate domain history and editorial relevance before approving a placement.');
 let table:string,find:string,lookup:SqlValue[],values:Record<string,SqlValue>,route:string;
 const now=Date.now();
 if(result.mode==='parasite'){
  table='parasite_targets';find='user_id = ? AND root_domain = ?';lookup=[userId,result.domain];route='parasite';
  values={name:result.live.title?.slice(0,150)||result.domain,url:result.url,root_domain:result.domain,cms:result.live.cmsGuess??null,comments_open:result.live.hasCommentForm?1:0,guest_posts:result.live.clusterHits.length?1:0,score:result.score,verdict:result.verdict,factors:JSON.stringify(factors),recommendations:JSON.stringify(recommendations),live:JSON.stringify(result.live),source:'live-crawl',last_scanned_at:now,updated_at:now};
 }else{
  if(!result.targetUrl)throw new Error('Missing backlink target');table='backlinks';find='user_id = ? AND source_url = ? AND target_url = ?';lookup=[userId,result.url,result.targetUrl];route='backlinks';
  const [existing]=await db.select().from(backlinks).where(and(eq(backlinks.userId,userId),eq(backlinks.sourceUrl,result.url),eq(backlinks.targetUrl,result.targetUrl))).limit(1);
  const prior=(existing?.metrics??{}) as {monitoring?:{last?:Observation}};const link=result.backlink?.matches[0];const monitoring=compareObservation(result,prior.monitoring?.last??null,existing?.anchorText??'');
  values={source_url:result.url,source_domain:result.domain,target_url:result.targetUrl,target_domain:new URL(result.targetUrl).hostname.replace(/^www\./,''),anchor_text:link?.anchor??'',anchor_type:'unknown',placement:link?.placement??'unknown',rel:link?.rel??'unknown',cms:result.live.cmsGuess??null,ip_block:result.network.ipBlock??null,indexed:null,site_wide:null,score:result.score,verdict:result.verdict,factors:JSON.stringify(factors),flags:JSON.stringify(result.checks.filter(c=>c.status==='review').map(c=>c.title)),source:'live-crawl',metrics:JSON.stringify({...prior,monitoring,live:result.live,recommendations,checker:result,linkState:{found:result.backlink?.found??false,inAnchorCount:result.backlink?.matches.length??0,context:result.live.title}}),last_checked_at:now,updated_at:now};
 }
 const gate=cachedId?"EXISTS (SELECT 1 FROM checker_results WHERE id=? AND user_id=? AND expires_at>? AND json_extract(result,'$.saved') IS NULL)":'1';
 const gateArgs:SqlValue[]=cachedId?[cachedId,userId,now]:[];
 const cols=Object.keys(values), vals=Object.values(values);const idSelect=`SELECT id FROM ${table} WHERE ${find} ORDER BY id LIMIT 1`;
 const insert=env.DB.prepare(`INSERT INTO ${table} (user_id,${cols.join(',')}) SELECT ?,${cols.map(()=>'?').join(',')} WHERE ${gate} AND NOT EXISTS (SELECT 1 FROM ${table} WHERE ${find})`).bind(userId,...vals,...gateArgs,...lookup);
 const update=env.DB.prepare(`UPDATE ${table} SET ${cols.map(c=>`${c}=?`).join(',')} WHERE id=(${idSelect}) AND ${gate}`).bind(...vals,...lookup,...gateArgs);
 const summary=`Live HTML check: HTTP ${result.live.status}; ${result.checks.length} evidence checks; ${result.live.wordCount} visible words. ${result.backlink?(result.backlink.found?'Target link verified.':'Target link not found in HTML.'):'Page-level heuristic, not a domain-wide guarantee.'}`;
 const log=env.DB.prepare(`INSERT INTO scans (user_id,entity_type,entity_id,entity_label,kind,score,verdict,summary,findings) SELECT ?,?,id,?,'thorough',?,?,?,? FROM ${table} WHERE id=(${idSelect}) AND ${gate}`).bind(userId,result.mode==='parasite'?'parasite':'backlink',result.domain,result.score,result.verdict,summary,JSON.stringify(result),...lookup,...gateArgs);
 const statements=[insert,update,log];
 if(cachedId)statements.push(env.DB.prepare(`UPDATE checker_results SET result=json_set(result,'$.saved',json_object('id',(${idSelect}),'href','/app/${route}/' || (${idSelect}))) WHERE id=? AND user_id=? AND expires_at>? AND json_extract(result,'$.saved') IS NULL`).bind(...lookup,...lookup,cachedId,userId,now));
 await env.DB.batch(statements);
 const [row]=result.mode==='parasite'?await db.select({id:parasiteTargets.id}).from(parasiteTargets).where(and(eq(parasiteTargets.userId,userId),eq(parasiteTargets.rootDomain,result.domain))).limit(1):await db.select({id:backlinks.id}).from(backlinks).where(and(eq(backlinks.userId,userId),eq(backlinks.sourceUrl,result.url),eq(backlinks.targetUrl,result.targetUrl!))).limit(1);
 if(!row)throw new Error('Check could not be saved');return {id:row.id,href:`/app/${route}/${row.id}`};
}
