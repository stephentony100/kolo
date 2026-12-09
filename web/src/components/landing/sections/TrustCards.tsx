import { Container, Reveal, SectionTitle } from "./shared";

// Neutral accent icons: green/red would read as paid/missed and gold as money arriving.
const POINTS = [
  {
    title: "Missed payments are handled",
    body: "A deposit covers a missed round. Anyone who falls behind has their own payout held until they catch up.",
    icon: <path d="M5 12.5l4.2 4.2L19 7" />,
  },
  {
    title: "Nothing gets stuck",
    body: "If a stock can't be bought for two weeks, the circle ends and each round's money goes out in USDC, with deposits returned.",
    icon: <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" />,
  },
  {
    title: "Small limits while we're new",
    body: "Up to $50 per circle or goal during the beta. Every contribution, cover and payout is public on Basescan.",
    icon: (
      <>
        <rect x="4" y="10" width="16" height="10" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
  },
  {
    title: "Everyone can see who's paid",
    body: "Everyone in the circle can see who has paid each round, who was covered, and whose turn is next.",
    icon: (
      <>
        <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="2.8" />
      </>
    ),
  },
];

/** Four cards in a 3 + 1 centred grid. No testimonials: the reasons are the product's own rules. */
export function TrustCards() {
  return (
    <section id="safety" className="scroll-mt-20 pt-20 pb-16 xl:pt-[120px] xl:pb-[90px]">
      <Container>
        <Reveal>
          <SectionTitle className="max-w-[16ch]">Built for trust, like any good ajo</SectionTitle>
        </Reveal>
        <ul className="mt-10 grid gap-4 md:grid-cols-2 md:gap-5 xl:mt-12 xl:grid-cols-3 xl:gap-[22px]">
          {POINTS.map((p, i) => (
            <Reveal
              as="li"
              key={p.title}
              className={`rounded-[22px] border border-line bg-panel p-6 shadow-[var(--k-shadow)] xl:p-[26px] ${i === 3 ? "xl:col-start-2" : ""}`}
            >
              <span aria-hidden className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent">
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {p.icon}
                </svg>
              </span>
              <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.015em]">{p.title}</h3>
              <p className="mt-1.5 text-[15px] text-muted">{p.body}</p>
            </Reveal>
          ))}
        </ul>
      </Container>
    </section>
  );
}
