'use client';
import { useRouter } from 'next/navigation';
export function SignOut() { const router=useRouter(); return <button className="btn w-full text-xs" onClick={async()=>{await fetch('/api/auth/logout',{method:'POST'});router.replace('/login');router.refresh();}}>Sign out</button>; }
