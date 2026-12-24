import Link from 'next/link';
import { CheckerConsole } from '@/components/checker-console';
import { Icon } from '@/components/ui';
import { InstallAppButton } from '@/components/pwa';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Free SEO Parasite & Backlink Checker' };

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  return <div className="checker-public-page">
    <header className="checker-public-header"><div><Link href="/" className="checker-brand"><span><Icon name="radar" className="h-5 w-5" /></span>StratSEO <small>STRATEGY WORKSPACE</small></Link><nav><Link href="/" className="active">Live checker</Link><Link href="/app/profile">Backlink intelligence</Link><Link href="/app/integrations">Ahrefs integration</Link></nav><div className="flex items-center gap-2"><InstallAppButton compact /><span className="hidden sm:block"><Link className="btn" href="/app">Open workspace <span>↗</span></Link></span></div></div></header>
    <main className="checker-public-main"><CheckerConsole initialMode={params.mode === 'backlink' ? 'backlink' : 'parasite'} initialUrl={params.url ?? ''} initialTarget={params.target ?? ''} /></main>
  </div>;
}
