import { requireRole, getJakartaTime } from "@/lib/auth/guards";
import { FinanceWorkspace } from "@/modules/finance/components/finance-workspace";
import { getFinanceDashboardAction } from "@/modules/finance/queries";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  await requireRole(["pengurus"]);
  const month = getJakartaTime().dateStr.slice(0, 7);
  const result = await getFinanceDashboardAction(month);
  if (!result.ok) return <div className="app-page p-6"><h1 className="text-2xl font-semibold">Keuangan Santri</h1><p role="alert" className="mt-4 text-sm text-destructive">{result.message}</p></div>;
  return <FinanceWorkspace students={result.data.students as never[]} initialPayments={result.data.payments as never[]} initialMonth={month} />;
}
