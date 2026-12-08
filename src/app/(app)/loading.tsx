import { Skeleton } from "@/components/ui/skeleton";

export default function AppLoading() {
  return (
    <div className="app-page mx-auto w-full max-w-6xl space-y-6 p-4 pb-20 sm:p-6" role="status" aria-label="Memuat workspace">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2"><Skeleton className="h-8 w-64" /><Skeleton className="h-4 w-96 max-w-full" /></div>
        <Skeleton className="hidden h-10 w-28 sm:block" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <Skeleton className="h-[26rem]" />
        <div className="space-y-4"><Skeleton className="h-48" /><Skeleton className="h-56" /></div>
      </div>
    </div>
  );
}
