import { requireRole } from "@/lib/auth/guards";
import { GuardianWorkspace } from "@/modules/guardian/components/guardian-workspace";
import { getGuardianDashboardAction } from "@/modules/guardian/queries";

export const dynamic = "force-dynamic";

export default async function GuardianPage() {
  await requireRole(["wali_santri"]);
  const result = await getGuardianDashboardAction();
  if (!result.ok) return <div className="app-page p-6"><h1 className="text-2xl font-semibold">Portal Wali Santri</h1><p role="alert" className="mt-4 text-sm text-destructive">{result.message}</p></div>;
  return <GuardianWorkspace initial={result.data} />;
}
