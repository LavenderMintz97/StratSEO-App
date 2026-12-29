import { randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import QRCode from 'qrcode';
import * as OTPAuth from 'otpauth';
import { db } from '@/db';
import { mfaChallenges, mfaSettings, users } from '@/db/schema';
import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { allowAuthAttempt, verifyPassword } from '@/lib/auth';
import { consumeMfaCode, digest, totp } from '@/lib/mfa';
import { openToken, sealToken } from '@/lib/secrets';
export const dynamic='force-dynamic';
export async function GET(){const auth=await requireApiUser();if('error'in auth)return auth.error;const [row]=await db.select({enabled:mfaSettings.enabled}).from(mfaSettings).where(eq(mfaSettings.userId,auth.user.id));return ok({enabled:row?.enabled===true});}
export async function POST(req:Request){
 const auth=await requireApiUser();if('error'in auth)return auth.error;const body=await readJson(req);const action=String(body.action||'');
 if(!(await allowAuthAttempt('mfa-settings',String(auth.user.id),12)))return bad('Too many attempts. Try again later.',429);
 if(action==='setup'||action==='disable'){const [user]=await db.select().from(users).where(eq(users.id,auth.user.id)).limit(1);if(!user||!verifyPassword(String(body.password||''),user.passwordHash))return bad('Password is incorrect.',403);}
 if(action==='setup'){
  const secret=new OTPAuth.Secret({size:20}).base32;const encrypted=sealToken(secret);const expiry=new Date(Date.now()+10*60_000);
  try{await db.transaction(async tx=>{const [existing]=await tx.select().from(mfaSettings).where(eq(mfaSettings.userId,auth.user.id)).for('update').limit(1);if(existing?.enabled)throw new Error('MFA is already enabled.');const changed=await tx.insert(mfaSettings).values({userId:auth.user.id,secret:encrypted,enabled:false,setupExpiresAt:expiry}).onConflictDoUpdate({target:mfaSettings.userId,set:{secret:encrypted,setupExpiresAt:expiry},setWhere:eq(mfaSettings.enabled,false)}).returning({userId:mfaSettings.userId});if(!changed.length)throw new Error('MFA is already enabled.');});}catch{return bad('Authenticator is already enabled or setup is unavailable.',409);}
  const uri=totp(secret,auth.user.email).toString();return ok({secret,qr:await QRCode.toDataURL(uri,{errorCorrectionLevel:'M',margin:1}),expiresAt:expiry.toISOString()});
 }
 if(action==='enable'){
  const code=String(body.code||'').trim();if(!/^\d{6}$/.test(code))return bad('Enter a six-digit authenticator code.');
  const codes=Array.from({length:10},()=>randomBytes(16).toString('hex'));
  const enabled=await db.transaction(async tx=>{const [row]=await tx.select().from(mfaSettings).where(and(eq(mfaSettings.userId,auth.user.id),eq(mfaSettings.enabled,false),gt(mfaSettings.setupExpiresAt,new Date()))).for('update').limit(1);if(!row)return false;const delta=totp(openToken(row.secret),auth.user.email).validate({token:code,window:1});if(delta===null)return false;await tx.update(mfaSettings).set({enabled:true,setupExpiresAt:null,lastCounter:Math.floor(Date.now()/30000)+delta,recoveryHashes:codes.map(digest)}).where(eq(mfaSettings.userId,auth.user.id));return true;});
  if(!enabled)return bad('Code is invalid or setup expired.',422);return ok({enabled:true,recoveryCodes:codes});
 }
 if(action==='disable'){const accepted=await consumeMfaCode(auth.user.id,auth.user.email,String(body.code||''));if(!accepted)return bad('Authenticator or recovery code is invalid.',403);await db.delete(mfaChallenges).where(eq(mfaChallenges.userId,auth.user.id));await db.delete(mfaSettings).where(eq(mfaSettings.userId,auth.user.id));return ok({enabled:false});}
 return bad('Unknown action.');
}
