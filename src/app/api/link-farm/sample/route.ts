import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { allowCheck } from '@/lib/checker-store';
import { normalizePublicUrl } from '@/lib/public-fetch';
import { runChecker } from '@/lib/checker-engine';
export const dynamic='force-dynamic'; export const maxDuration=60;
export async function POST(req:Request){
 const auth=await requireApiUser();if('error' in auth)return auth.error;const body=await readJson(req);const raw=body.urls;
 if(!Array.isArray(raw)||raw.length<1||raw.length>3||raw.some(x=>typeof x!=='string'||!x.trim()))return bad('Provide 1 to 3 public page URLs.');
 let urls:string[];try{const site=normalizePublicUrl(String(body.site||''));urls=raw.map(x=>normalizePublicUrl(x).href);if(new Set(urls).size!==urls.length||urls.some(x=>new URL(x).origin!==site.origin))throw new Error();}catch{return bad('Choose distinct public URLs from the same site origin.');}
 if(!(await allowCheck(`checker:user:${auth.user.id}`,60)))return bad('Scan limit reached. Try again later.',429);
 const results=await Promise.allSettled(urls.map(url=>runChecker(url,'parasite')));
 return ok({scope:'static-html',pages:results.map((r,i)=>r.status==='fulfilled'?{url:urls[i],result:r.value}:{url:urls[i],error:r.reason instanceof Error?r.reason.message:'Page check failed.'}),note:'Each page is fetched independently with robots checks. JavaScript is not rendered; this is not a site-wide crawl.'});
}
