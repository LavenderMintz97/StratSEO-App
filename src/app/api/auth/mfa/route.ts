import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { bad, ok, readJson } from '@/lib/api-helpers';
import { allowAuthAttempt, setSessionCookie } from '@/lib/auth';
import { clearMfaCookie, consumeMfaCode, currentMfaChallenge } from '@/lib/mfa';
export const dynamic='force-dynamic';
export async function POST(req:Request){const origin=req.headers.get('origin');try{if(origin&&new URL(origin).host!==req.headers.get('host'))return bad('Cross-origin request denied.',403);}catch{return bad('Invalid origin.',403);}const challenge=await currentMfaChallenge();if(!challenge)return bad('Sign-in challenge expired. Sign in again.',401);if(!(await allowAuthAttempt('mfa-login',String(challenge.userId),8)))return bad('Too many attempts. Try again later.',429);const [user]=await db.select().from(users).where(eq(users.id,challenge.userId)).limit(1);if(!user)return bad('Sign-in failed.',401);const body=await readJson(req);const valid=await consumeMfaCode(user.id,user.email,String(body.code||''),challenge.hash);if(!valid)return bad('Authenticator or recovery code is invalid.',401);await clearMfaCookie();await setSessionCookie(user.id);return ok({authenticated:true});}
