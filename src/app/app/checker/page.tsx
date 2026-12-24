import { CheckerConsole } from '@/components/checker-console';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Run a live check' };
export default async function WorkspaceChecker({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  return <CheckerConsole initialMode={params.mode === 'backlink' ? 'backlink' : 'parasite'} initialUrl={params.url ?? ''} initialTarget={params.target ?? ''} />;
}
