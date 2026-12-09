"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1160px] px-4 sm:px-6 xl:px-0 ${className}`}>{children}</div>;
}

/** Fades and rises 24px into place the first time it scrolls into view (instant under reduced motion, via CSS). */
export function Reveal({
  as: Tag = "div",
  children,
  className = "",
  style,
  id,
}: {
  as?: "div" | "article" | "section" | "li";
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.classList.add("in");
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref as never} id={id} style={style} className={`k-reveal ${className}`}>
      {children}
    </Tag>
  );
}

export function SectionTitle({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <h2
      style={style}
      className={`text-[34px] leading-[1.04] font-semibold tracking-[-0.05em] sm:text-[44px] xl:text-[56px] xl:leading-[1.02] ${className}`}
    >
      {children}
    </h2>
  );
}

/** The kolo wordmark mark used inside notification mock-ups. */
export function AppIcon({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#0f1330] text-[12px] font-bold tracking-[-0.06em] text-white ${className}`}
    >
      kolo
    </span>
  );
}

/** Strip the corporate suffixes for display: "NVIDIA Corporation" → "NVIDIA". */
export function shortName(name: string): string {
  return name.replace(/,? Inc\.|,? PBC| Corporation| Corp\.| Platforms| Group| Internet|\.com/g, "").replace("Space Exploration Technologies", "SpaceX");
}
