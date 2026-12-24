import Link from "next/link";
import { Icon } from "@/components/ui";

export const metadata = { title: "ParasiteCheck is offline" };

export default function OfflinePage() {
  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <section className="panel w-full max-w-lg p-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-xl border border-[rgba(79,227,176,0.4)] bg-[rgba(79,227,176,0.08)] text-mint"><Icon name="radar" className="h-7 w-7" /></div>
        <p className="label mt-5">ParasiteCheck · app shell</p>
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-2xl font-semibold text-fog">You&apos;re offline</h1>
        <p className="mt-3 text-sm leading-6 text-mute">The app is installed, but live website scans need an internet connection. Reconnect and open the checker to run a new scan. Previously downloaded reports remain available in your files.</p>
        <Link href="/" className="btn btn-primary mt-6"><Icon name="refresh" className="h-4 w-4" /> Reconnect &amp; open checker</Link>
      </section>
    </main>
  );
}
