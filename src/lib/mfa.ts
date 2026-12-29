import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { and, eq, gt } from 'drizzle-orm';
import * as OTPAuth from 'otpauth';
import { db } from '@/db';
import { mfaChallenges, mfaSettings } from '@/db/schema';
import { openToken } from '@/lib/secrets';
export const digest=(x:string)=>createHash('sha256').update(x).digest('hex');
const COOKIE='pc_mfa_challenge';
export function totp(secret:string,email:string){return new OTPAuth.TOTP({issuer:'StratSEO',label:email,algorithm:'SHA1',digits:6,period:30,secret:OTPAuth.Secret.fromBase32(secret)});}
export async function startMfaChallenge(userId:number){const token=randomBytes(32).toString('base64url');await db.insert(mfaChallenges).values({tokenHash:digest(token),userId,expiresAt:new Date(Date.now()+5*60_000)});(await cookies()).set(COOKIE,token,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:300});}
export async function currentMfaChallenge(){const token=(await cookies()).get(COOKIE)?.value;if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;const hash=digest(token);const [row]=await db.select().from(mfaChallenges).where(and(eq(mfaChallenges.tokenHash,hash),gt(mfaChallenges.expiresAt,new Date()))).limit(1);return row?{...row,hash}:null;}
export async function consumeMfaCode(userId:number,email:string,code:string,challengeHash?:string){return db.transaction(async tx=>{
 if(challengeHash){const [c]=await tx.select().from(mfaChallenges).where(and(eq(mfaChallenges.tokenHash,challengeHash),eq(mfaChallenges.userId,userId),gt(mfaChallenges.expiresAt,new Date()))).for('update').limit(1);if(!c)return false;}
 const [row]=await tx.select().from(mfaSettings).where(and(eq(mfaSettings.userId,userId),eq(mfaSettings.enabled,true))).for('update').limit(1);if(!row)return false;
 const normalized=code.trim();let accepted=false;const hashes=Array.isArray(row.recoveryHashes)?row.recoveryHashes.filter((x):x is string=>typeof x==='string'):[];
 if(/^\d{6}$/.test(normalized)){const delta=totp(openToken(row.secret),email).validate({token:normalized,window:1});if(delta!==null){const counter=Math.floor(Date.now()/30000)+delta;if(row.lastCounter===null||counter>row.lastCounter){await tx.update(mfaSettings).set({lastCounter:counter}).where(eq(mfaSettings.userId,userId));accepted=true;}}}
 else if(/^[A-Fa-f0-9]{32}$/.test(normalized)){const hash=digest(normalized.toLowerCase());if(hashes.includes(hash)){await tx.update(mfaSettings).set({recoveryHashes:hashes.filter(x=>x!==hash)}).where(eq(mfaSettings.userId,userId));accepted=true;}}
 if(accepted&&challengeHash)await tx.delete(mfaChallenges).where(eq(mfaChallenges.tokenHash,challengeHash));return accepted;
});}
export async function clearMfaCookie(){(await cookies()).set(COOKIE,'',{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:0});}
