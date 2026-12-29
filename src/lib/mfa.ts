import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { and, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import * as OTPAuth from 'otpauth';
import { db } from '@/db';
import { mfaChallenges, mfaSettings } from '@/db/schema';
import { openToken } from '@/lib/secrets';
export const digest=(x:string)=>createHash('sha256').update(x).digest('hex');
const COOKIE='pc_mfa_challenge';
export function totp(secret:string,email:string){return new OTPAuth.TOTP({issuer:'StratSEO',label:email,algorithm:'SHA1',digits:6,period:30,secret:OTPAuth.Secret.fromBase32(secret)});}
export async function startMfaChallenge(userId:number){const token=randomBytes(32).toString('base64url');await db.insert(mfaChallenges).values({tokenHash:digest(token),userId,expiresAt:new Date(Date.now()+5*60_000)});(await cookies()).set(COOKIE,token,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:300});}
export async function currentMfaChallenge(){const token=(await cookies()).get(COOKIE)?.value;if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;const hash=digest(token);const [row]=await db.select().from(mfaChallenges).where(and(eq(mfaChallenges.tokenHash,hash),gt(mfaChallenges.expiresAt,new Date()))).limit(1);return row?{...row,hash}:null;}
export async function consumeMfaCode(userId:number,email:string,code:string,challengeHash?:string){
 const [row]=await db.select().from(mfaSettings).where(and(eq(mfaSettings.userId,userId),eq(mfaSettings.enabled,true))).limit(1);if(!row)return false;
 const normalized=code.trim();const hashes=Array.isArray(row.recoveryHashes)?row.recoveryHashes.filter((x):x is string=>typeof x==='string'):[];
 const challengeGuard=challengeHash?sql`exists(select 1 from mfa_challenges where token_hash=${challengeHash} and user_id=${userId} and expires_at > ${Date.now()})`:undefined;
 let change;
 if(/^\d{6}$/.test(normalized)){const delta=totp(openToken(row.secret),email).validate({token:normalized,window:1});if(delta===null)return false;const counter=Math.floor(Date.now()/30000)+delta;change=db.update(mfaSettings).set({lastCounter:counter}).where(and(eq(mfaSettings.userId,userId),eq(mfaSettings.enabled,true),or(isNull(mfaSettings.lastCounter),lt(mfaSettings.lastCounter,counter)),challengeGuard)).returning({userId:mfaSettings.userId});}
 else if(/^[A-Fa-f0-9]{32}$/.test(normalized)){const hash=digest(normalized.toLowerCase());if(!hashes.includes(hash))return false;change=db.update(mfaSettings).set({recoveryHashes:hashes.filter(x=>x!==hash)}).where(and(eq(mfaSettings.userId,userId),eq(mfaSettings.enabled,true),sql`${mfaSettings.recoveryHashes} = ${JSON.stringify(hashes)}`,challengeGuard)).returning({userId:mfaSettings.userId});}
 else return false;
 if(challengeHash){const [updated]=await db.batch([change,db.delete(mfaChallenges).where(and(eq(mfaChallenges.tokenHash,challengeHash),eq(mfaChallenges.userId,userId)))]);return updated.length===1;}
 const updated=await change;return updated.length===1;
}
export async function clearMfaCookie(){(await cookies()).set(COOKIE,'',{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:0});}
