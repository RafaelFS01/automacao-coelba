import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-800',
        className
      )}
    />
  );
}

export function TableRowsSkeleton({
  rows = 5,
  columns = 5,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={rowIdx}>
          {Array.from({ length: columns }).map((__, colIdx) => (
            <td key={colIdx} className="px-4 py-3.5">
              <Skeleton
                className={cn(
                  'h-4',
                  colIdx === 0 ? 'w-32' : colIdx === columns - 1 ? 'ml-auto w-16' : 'w-24'
                )}
              />
              {colIdx === 0 && <Skeleton className="mt-1.5 h-3 w-44" />}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function MobileCardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-800">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-52" />
            </div>
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <div className="space-y-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/40">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3 w-48" />
          </div>
          <div className="flex items-center justify-between pt-1">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-7 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
