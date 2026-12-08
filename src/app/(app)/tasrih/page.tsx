import { requireRole } from "@/lib/auth/guards";
import TasrihWorkspace from "@/modules/gate-pass/tasrih-workspace";

export const dynamic = "force-dynamic";

export default async function TasrihPage() {
  const user = await requireRole(["santri", "pengurus", "koordinator"]);
  return <div className="app-page mx-auto w-full max-w-5xl space-y-6 p-4 pb-20 sm:p-6"><header><h1 className="text-2xl font-semibold tracking-tight">E-Tasrih / Gate Pass</h1><p className="mt-2 text-sm text-muted-foreground">Pencatatan keluar-kembali dengan QR, status terhitung WIB, dan pemeriksaan dalam scope tim.</p></header><TasrihWorkspace user={user} /></div>;
}
