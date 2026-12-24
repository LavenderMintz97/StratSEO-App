import { ok, requireApiUser } from "@/lib/api-helpers";
import { rescoreAllBacklinks, rescoreAllParasite } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** POST /api/graph/rescore — recompute PBN + parasite scores with current cluster topology. */
export async function POST() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const [updated, publishers] = await Promise.all([rescoreAllBacklinks(auth.user.id), rescoreAllParasite(auth.user.id)]);
  return ok({ updated, publishers });
}
