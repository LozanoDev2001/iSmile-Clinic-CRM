const KPI_COUNT = 8;
const block = "animate-pulse rounded-[24px] bg-white/80 motion-reduce:animate-none";

/** Skeleton in the Overview's shape: header, tabs with filters, 4 × 2 KPIs, revenue beside Mia, three cards. */
export default function ReportsLoading() {
  return (
    <div role="status" aria-label="Loading reports" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-white/80 motion-reduce:animate-none" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-white/60 motion-reduce:animate-none" />
      </div>
      <div className="h-12 w-[460px] max-w-full animate-pulse rounded-full bg-white/80 motion-reduce:animate-none" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: KPI_COUNT }, (_, i) => (
          <div key={i} className={`${block} h-[104px] rounded-[20px]`} />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(300px,24%)]">
        <div className={`${block} h-[360px]`} />
        <div className={`${block} h-[360px] bg-[#0E2A47]/80`} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`${block} h-[260px]`} />
        ))}
      </div>
      <span className="sr-only">Loading reports…</span>
    </div>
  );
}
