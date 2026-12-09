import type { ReactNode } from "react";
import { PARTNER_LOGOS } from "@/lib/logos";
import { Container, Reveal } from "./shared";

/**
 * What Kolo is built on, logos straight on the page. "Built with" is factual: we use these. It must never read as
 * them backing Kolo, so no card, no "partners", no "trusted by".
 */
export function BuiltWith() {
  return (
    <section aria-label="Built with" className="pb-16 xl:pb-[90px]">
      <Container>
        <Reveal className="flex flex-wrap items-center justify-center gap-x-9 gap-y-4 py-2">
          <span className="w-full text-center text-[13px] text-faint sm:w-auto">Built with</span>
          <Mark label="Base">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <rect x="2" y="2" width="20" height="20" rx="3" fill="#0000FF" />
            </svg>
          </Mark>
          <Mark label="Coinbase tokenized stocks">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path fill="#0052FF" fillRule="evenodd" d={PARTNER_LOGOS.coinbase} />
            </svg>
          </Mark>
          <Mark label="Chainlink">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path fill="#375BD2" d={PARTNER_LOGOS.chainlink} />
            </svg>
          </Mark>
          <Mark label="Aerodrome">
            {/* eslint-disable-next-line @next/next/no-img-element -- 22px vendored mark, nothing to optimise */}
            <img src="/logos/aerodrome.png" alt="" width={22} height={22} decoding="async" className="size-[22px] rounded-full" />
          </Mark>
        </Reveal>
      </Container>
    </section>
  );
}

function Mark({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-[9px] text-[16px] font-semibold tracking-[-0.02em] text-muted">
      {children}
      {label}
    </span>
  );
}
