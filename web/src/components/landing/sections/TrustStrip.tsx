import { Container, Reveal } from "./shared";

/** Security band under the hero: the one promise that matters most, and a way to read the rest. */
export function TrustStrip() {
  return (
    <section className="pt-14 pb-12 xl:pt-[72px] xl:pb-16">
      <Container>
        <Reveal className="flex flex-wrap items-center gap-x-6 gap-y-5">
          <span
            aria-hidden
            className="grid size-[72px] shrink-0 place-items-center rounded-full border border-line bg-accent-soft text-accent shadow-[0_0_0_8px_var(--k-line2),var(--k-shadow)] xl:size-[84px]"
          >
            <svg viewBox="0 0 24 24" className="size-7 xl:size-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
          </span>
          <div className="min-w-[240px] flex-1">
            <h2 className="text-[21px] font-semibold tracking-[-0.03em]">Your money never sits with us</h2>
            <p className="mt-1 max-w-[56ch] text-muted">
              USDC and stocks stay in your own account or in your circle&apos;s onchain ledger. Kolo has no way to withdraw them.
            </p>
          </div>
          <a
            href="#safety"
            className="inline-flex items-center gap-2.5 rounded-full border border-line bg-panel px-[18px] py-3 text-[15px] font-medium shadow-[var(--k-shadow)] transition-colors hover:bg-bg2"
          >
            How Kolo keeps it safe <span aria-hidden className="text-[20px] leading-none">›</span>
          </a>
        </Reveal>
      </Container>
    </section>
  );
}
