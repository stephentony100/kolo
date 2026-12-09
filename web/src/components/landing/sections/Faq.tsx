import { GAS_SPONSORED } from "@/lib/chain";
import { Container, Reveal, SectionTitle } from "./shared";

const QUESTIONS: [string, string][] = [
  [
    "What is a tokenized stock?",
    "A token issued by Coinbase that tracks the price of one US company's share, including reinvested dividends. You hold it in your Kolo account on Base. It isn't a share in a brokerage account and has no voting rights.",
  ],
  [
    "Who can use Kolo?",
    "People outside the United States in countries where Coinbase tokenized stocks are available. You confirm this when you sign up.",
  ],
  [
    "How do I add money?",
    "Send USDC on the Base network to your Kolo address from an exchange like Binance or Bybit, or from a P2P seller. Your circle organizer can also send you USDC from inside Kolo.",
  ],
  [
    "What does it cost?",
    GAS_SPONSORED
      ? "Kolo charges no fees, and with a Kolo account you never pay gas. Each stock purchase includes the exchange's small trading fee, about 0.02% to 0.05%."
      : "Kolo charges no fees. Each transaction pays Base's small network fee, and each stock purchase includes the exchange's small trading fee, about 0.02% to 0.05%.",
  ],
  [
    "What if someone doesn't pay?",
    "After a 48-hour grace period their deposit covers the round. If they keep missing, their own payout is held until they catch up, and at the end anything still held is shared among the members who paid.",
  ],
  [
    "Can I lose money?",
    "Yes. Stocks can go down as well as up, and Kolo doesn't pay interest or promise returns. Only save what you're comfortable holding in stocks.",
  ],
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 bg-bg2 py-20 xl:py-[120px]">
      <Container className="grid gap-10 md:grid-cols-[1fr_1.6fr] md:gap-16">
        <Reveal>
          <p className="text-[14px] font-semibold text-accent">FAQ</p>
          <SectionTitle className="mt-2">Questions</SectionTitle>
          <p className="mt-4 max-w-[40ch] text-muted">Still unsure? Ask in your circle&apos;s WhatsApp group: someone there probably asked already.</p>
        </Reveal>
        <Reveal>
          {QUESTIONS.map(([q, a], i) => (
            <details key={q} open={i === 0} className="group border-b border-line py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[17px] font-semibold tracking-[-0.015em] [&::-webkit-details-marker]:hidden">
                {q}
                <span
                  aria-hidden
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent transition-transform duration-200 group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-2.5 max-w-[62ch] text-muted">{a}</p>
            </details>
          ))}
        </Reveal>
      </Container>
    </section>
  );
}
