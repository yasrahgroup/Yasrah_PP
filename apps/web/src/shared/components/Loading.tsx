export function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-brand-primary)]" />
      <span className="ml-2 text-body-md text-[var(--color-text-secondary)]">Loading...</span>
    </div>
  );
}

export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="card space-y-3" role="status" aria-label="Loading records">
      <div className="h-5 w-48 rounded bg-[var(--color-neutral-200)] animate-pulse" />
      <div className="space-y-2 pt-2">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: columns }).map((_, cIdx) => (
              <div key={cIdx} className="h-4 rounded bg-[var(--color-neutral-200)] animate-pulse" />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">Loading records...</span>
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" role="status" aria-label="Loading summary">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="card p-4 space-y-2">
          <div className="h-3 w-24 rounded bg-[var(--color-neutral-200)] animate-pulse" />
          <div className="h-7 w-16 rounded bg-[var(--color-neutral-200)] animate-pulse" />
        </div>
      ))}
      <span className="sr-only">Loading summary...</span>
    </div>
  );
}
