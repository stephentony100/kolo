/** The wordmark: lowercase "kolo" in Geist with the sun's gold dot after it. */
export function Wordmark({ className = "", light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-baseline text-[22px] font-bold leading-none tracking-[-0.06em] ${light ? "text-white" : "text-ink"} ${className}`}>
      kolo
      <span aria-hidden className="ml-[2px] inline-block size-[0.3em] translate-y-[0.02em] rounded-full bg-[#e39a2d]" />
    </span>
  );
}
