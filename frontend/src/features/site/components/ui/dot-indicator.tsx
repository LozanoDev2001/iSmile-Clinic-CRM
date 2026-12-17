/** A row of small grey dots; the current one is a short darker dash. Each dot jumps to its item. */
export function DotIndicator({ labels, current, onSelect, className = "" }: { labels: string[]; current: number; onSelect: (index: number) => void; className?: string }) {
  return (
    <div className={`items-center justify-center ${className}`}>
      {labels.map((label, i) => (
        <button key={i} type="button" onClick={() => onSelect(i)} aria-label={label} aria-current={i === current} className="group px-[3px] py-2">
          <span
            className={`block h-2 rounded-full transition-all duration-500 motion-reduce:transition-none ${i === current ? "w-5 bg-neutral-500" : "w-2 bg-neutral-300 group-hover:bg-neutral-400"}`}
          />
        </button>
      ))}
    </div>
  );
}
