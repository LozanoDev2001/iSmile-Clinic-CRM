/** "+12%" in green or "−8%" in red, for a change against the previous period. */
export function GrowthText({ value }: { value: number }) {
  return (
    <span className={value >= 0 ? "text-[#1F7A4D]" : "text-[#A1301F]"}>
      {value >= 0 ? "+" : "−"}
      {Math.abs(value)}%
    </span>
  );
}
