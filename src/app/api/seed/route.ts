import { ok, requireApiUser } from "@/lib/api-helpers";
import { seedWorkspace } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const result = await seedWorkspace(auth.user.id);
  return ok(result);
}
