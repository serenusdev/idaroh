import { requireRole, getJakartaTime } from "@/lib/auth/guards";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { FinanceAggregateWorkspace, FinanceWorkspace } from "@/modules/finance/components/finance-workspace";
import { getFinanceDashboardAction, getFinanceMonthSummaryAction } from "@/modules/finance/queries";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const user = await requireRole(["pengurus", "yayasan"]);
  const month = getJakartaTime().dateStr.slice(0, 7);
  if (hasAnyRole(user, ["yayasan"]) && !hasAnyRole(user, ["pengurus"])) {
    const aggregate = await getFinanceMonthSummaryAction(month);
    if (!aggregate.ok) return <div className="app-page p-6"><h1 className="text-2xl font-semibold">Keuangan Santri</h1><p role="alert" className="mt-4 text-sm text-destructive">{aggregate.message}</p></div>;
    return <div className="app-page mx-auto w-full max-w-6xl space-y-6 p-4 pb-20 sm:p-6"><header><h1 className="text-2xl font-semibold">Keuangan Santri</h1><p className="mt-2 text-sm text-muted-foreground">Pengawasan agregat Yayasan tanpa identitas santri.</p></header><FinanceAggregateWorkspace summary={aggregate.data} /></div>;
  }
  const result = await getFinanceDashboardAction(month);
  if (!result.ok) return <div className="app-page p-6"><h1 className="text-2xl font-semibold">Keuangan Santri</h1><p role="alert" className="mt-4 text-sm text-destructive">{result.message}</p></div>;
  return <FinanceWorkspace students={result.data.students as never[]} initialPayments={result.data.payments as never[]} initialMonth={month} />;
}
