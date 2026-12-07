/** Navigation icons (24px grid, 2px stroke). `active` fills the shape for the phone tab bar. */
export function HomeIcon({ active = false, className = "size-[18px]" }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
export function RingIcon({ active = false, className = "size-[18px]" }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 2.3" />
      {active && <circle cx="12" cy="12" r="3.5" fill="currentColor" />}
    </svg>
  );
}
export function TargetIcon({ active = false, className = "size-[18px]" }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="4" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
export function PlusIcon({ active = false, className = "size-[18px]" }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="9" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
      <path d="M12 8v8M8 12h8" stroke={active ? "var(--k-bg)" : "currentColor"} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
export function ChartIcon({ className = "size-[18px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}
export function LockIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
export function BackIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A small progress ring (goals in the sidebar). */
export function ProgressRing({ value, className = "size-4" }: { value: number; className?: string }) {
  const c = 2 * Math.PI * 6;
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden>
      <circle cx="8" cy="8" r="6" fill="none" stroke="var(--k-line)" strokeWidth="2.4" />
      <circle
        cx="8"
        cy="8"
        r="6"
        fill="none"
        stroke="var(--k-accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray={`${Math.max(0.02, Math.min(1, value)) * c} ${c}`}
        transform="rotate(-90 8 8)"
      />
    </svg>
  );
}
