/**
 * Next.js App Router automatic Suspense fallback for the (app) route group.
 * Shown while server components in this group are resolving.
 */
export default function AppLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="flex items-center gap-3" role="status" aria-live="polite">
        <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
        <span className="text-sm font-medium text-on-surface">Menyiapkan data sistem</span>
      </div>
    </div>
  );
}
