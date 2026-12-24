import { eq } from "drizzle-orm";
import { db } from "@/db";
import { backlinks, parasiteTargets } from "@/db/schema";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  const [targets, links] = await Promise.all([
    db.select({ id: parasiteTargets.id, score: parasiteTargets.score }).from(parasiteTargets).where(eq(parasiteTargets.userId, user.id)),
    db.select({ id: backlinks.id, score: backlinks.score }).from(backlinks).where(eq(backlinks.userId, user.id)),
  ]);

  return (
    <Shell
      user={{ name: user.name, email: user.email, role: user.role }}
      counts={{ parasite: targets.length, backlinks: links.length, toxic: [...targets, ...links].filter((r) => r.score >= 60).length }}
    >
      {children}
    </Shell>
  );
}
