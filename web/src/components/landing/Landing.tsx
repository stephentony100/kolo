"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { STOCKS } from "@kolo/shared";
import { SunriseSky, Wordmark } from "@/components/Sunrise";
import { RotationRing, type Slot } from "@/components/RotationRing";
import { StockMark } from "@/components/ui";

/**
 * Landing page for signed-out visitors. Every visual is the real product (ring, notices, goal progress) rather
 * than a description of it. No testimonials or partner logos: Kolo is new, and implying endorsements is against
 * the hackathon rules.
 */
export function Landing({ onStart, onExistingWallet, pending, error }: {
  onStart: () => void;
  onExistingWallet: () => void;
  pending: boolean;
  error?: string | null;
}) {
  return (
    <div className="bg-paper text-ink">
      <Hero onStart={onStart} onExistingWallet={onExistingWallet} pending={pending} error={error} />
      <HowItWorks />
      <HonestPrice />
      <Goals />
      <Safety />
      <Stocks />
      <Questions />
      <FinalCall onStart={onStart} pending={pending} />
      <Footer />
    </div>
  );
}

function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1120px] px-5 sm:px-8 ${className}`}>{children}</div>;
}

function StartButton({ onClick, pending, children }: { onClick: () => void; pending: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className="rounded-full bg-white px-7 py-4 text-[17px] font-bold text-night shadow-[0_10px_30px_-10px_rgb(21_26_69/0.6)] transition-transform active:scale-[0.98] disabled:opacity-70"
    >
      {pending ? "Opening Face ID…" : children}
    </button>
  );
}

// ---------------------------------------------------------------- hero

function Hero({ onStart, onExistingWallet, pending, error }: {
  onStart: () => void;
  onExistingWallet: () => void;
  pending: boolean;
  error?: string | null;
}) {
  return (
    <header className="relative isolate overflow-hidden bg-night">
      <SunriseSky className="absolute inset-0 -z-10 h-full w-full" />
      <Container className="flex items-center justify-between pt-[max(env(safe-area-inset-top),18px)]">
        <Wordmark light />
        <nav aria-label="Page" className="hidden items-center gap-8 text-[15px] text-white/80 md:flex">
          <a href="#how" className="hover:text-white">How it works</a>
          <a href="#safety" className="hover:text-white">Safety</a>
          <a href="#questions" className="hover:text-white">Questions</a>
        </nav>
        <button type="button" onClick={onStart} disabled={pending} className="rounded-full bg-white/12 px-4 py-2 text-[15px] font-bold text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/20">
          Start saving
        </button>
      </Container>

      <Container className="pt-14 pb-[360px] text-center sm:pt-24 sm:pb-[460px]">
        <h1 className="mx-auto max-w-[13ch] text-[44px] leading-[1.04] text-white sm:text-[76px]">
          Save with your people. Get paid in US stocks.
        </h1>
        <p className="mx-auto mt-6 max-w-[46ch] text-[17px] text-white/85 sm:text-[19px]">
          Kolo is your ajo, on Base. Everyone puts in a little each week, and when it&apos;s your turn the pot arrives
          as shares of companies like NVIDIA and Apple.
        </p>
        <div className="mt-9 flex flex-col items-center gap-3">
          <StartButton onClick={onStart} pending={pending}>Start saving</StartButton>
          <button type="button" onClick={onExistingWallet} disabled={pending} className="text-[15px] text-white/80 underline-offset-4 hover:underline">
            I already have a wallet
          </button>
          {error && <p role="alert" className="mt-2 rounded-xl bg-white/90 px-4 py-2 text-[14px] text-missed">{error}</p>}
        </div>
        <p className="mt-6 text-[14px] text-white/70">Sign up with Face ID or your fingerprint. No seed phrase, no gas fees.</p>
      </Container>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
        <PhonePreview />
      </div>
    </header>
  );
}

/** A real circle screen, rendered with the app's own components, rising from the lagoon. */
function PhonePreview() {
  const slots: Slot[] = [
    { position: 1, state: "paid-out", isMe: false },
    { position: 2, state: "turn", isMe: true },
    { position: 3, state: "upcoming", isMe: false },
    { position: 4, state: "upcoming", isMe: false },
  ];
  return (
    <div
      aria-label="Preview of a circle in Kolo: round 2 of 4, $20 in the pot for you"
      role="img"
      className="relative w-[260px] translate-y-[38%] rounded-[44px] bg-night p-[9px] shadow-[0_40px_80px_-30px_rgb(21_26_69/0.9)] sm:w-[300px] sm:translate-y-[30%]"
    >
      <div className="overflow-hidden rounded-[36px] bg-paper px-4 pt-5 pb-8 text-left">
        <div className="mx-auto mb-4 h-[5px] w-16 rounded-full bg-line" />
        <p className="font-display text-[22px] text-night">Lekki girls</p>
        <p className="text-[12px] text-muted">$5.00 a week, NVDA + AAPL</p>
        <div className="mt-2 flex justify-center">
          <RotationRing slots={slots} size={200}>
            <p className="text-[11px] text-muted">Round 2 of 4</p>
            <p className="font-display text-[26px] text-night tabular">$20.00</p>
            <p className="text-[11px] text-muted">in the pot for you</p>
          </RotationRing>
        </div>
        <div className="mt-2 rounded-2xl bg-white px-3 py-3 text-[13px]">
          <p className="font-bold">Round 2: $5.00</p>
          <p className="text-muted">Due Mon 7 Dec</p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- how a circle works

function HowItWorks() {
  const steps = [
    {
      title: "Start a circle and share the link",
      body: "Choose how much, how often, and which stocks the pot buys. Drop the link in your WhatsApp group; friends join with two taps.",
    },
    {
      title: "Everyone puts in each round",
      body: "One tap to pay your $5 of USDC. Everyone also puts down a deposit of one round, which covers anyone who misses.",
    },
    {
      title: "The pot buys stocks for whoever's turn it is",
      body: "At the deadline Kolo buys the stocks and sends them straight to that round's member. Then the next person's turn begins.",
    },
  ];
  return (
    <section id="how" className="scroll-mt-6 pt-[min(52vw,230px)] pb-20 sm:pt-[220px] sm:pb-28">
      <Container className="grid items-center gap-14 md:grid-cols-[1.1fr_1fr]">
        <div>
          <h2 className="max-w-[16ch] text-[36px] sm:text-[48px]">The ajo you know, with stocks at the end of it.</h2>
          <ol className="mt-10 space-y-8">
            {steps.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[44px_1fr] gap-4">
                <span className="grid size-11 place-items-center rounded-full bg-night font-display text-[20px] text-white">{i + 1}</span>
                <div>
                  <h3 className="font-sans text-[19px] font-bold tracking-normal text-ink">{s.title}</h3>
                  <p className="mt-1 max-w-[46ch] text-muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <TurnDiagram />
      </Container>
    </section>
  );
}

function TurnDiagram() {
  const slots: Slot[] = [1, 2, 3, 4, 5, 6].map((p) => ({
    position: p,
    state: p < 3 ? "paid-out" : p === 3 ? "turn" : "upcoming",
    isMe: false,
  }));
  return (
    <figure className="mx-auto w-full max-w-[400px]">
      <div className="rounded-[32px] bg-card p-6 sm:p-8">
        <div className="flex justify-center">
          <RotationRing slots={slots} size={280}>
            <p className="text-[13px] text-muted">Round 3 of 6</p>
            <p className="font-display text-[34px] text-night tabular">$30.00</p>
            <p className="text-[13px] text-muted">to member 3</p>
          </RotationRing>
        </div>
      </div>
      <figcaption className="mt-4 px-2 text-[15px] text-muted">
        Each arc is a member. Filled arcs have had their turn, gold is this round, and the rest are still to come.
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- honest pricing

function HonestPrice() {
  return (
    <section className="bg-haze-50 py-20 sm:py-28">
      <Container className="grid items-center gap-12 md:grid-cols-2">
        <div className="space-y-4 md:order-2">
          <div className="rounded-3xl bg-white p-5 shadow-[0_20px_50px_-30px_rgb(21_26_69/0.45)]">
            <div className="flex items-start gap-3">
              <span className="mt-1 grid size-9 shrink-0 place-items-center rounded-xl bg-night">
                <Wordmark light className="!text-[12px]" />
              </span>
              <div>
                <p className="font-bold">Your Lekki girls payout arrived</p>
                <p className="text-[15px] text-muted">$20.00 from round 2 is now in your account as 0.066 NVDA and 0.028 AAPL.</p>
              </div>
            </div>
          </div>
          <div className="ml-6 rounded-3xl bg-gold-50 p-5 text-[15px] text-[#6b4a0c] sm:ml-12">
            <b>Payout waiting:</b> US market closed. Waiting for a fresh price before buying. It goes out automatically as
            soon as it can.
          </div>
        </div>
        <div className="md:order-1">
          <h2 className="max-w-[15ch] text-[36px] sm:text-[48px]">Bought at a fair price, or not at all.</h2>
          <p className="mt-5 max-w-[48ch] text-[18px] text-muted">
            Every purchase is checked against Coinbase&apos;s reference price for the stock. If the US market is closed or
            the exchange price is more than 1% off, Kolo waits and tells your circle why, instead of overpaying.
          </p>
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- goals

function Goals() {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <h2 className="max-w-[18ch] text-[36px] sm:text-[48px]">Between payouts, save on your own.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <div className="rounded-[32px] bg-card p-7">
            <p className="text-[15px] text-muted">Aim for a share</p>
            <p className="mt-1 font-display text-[30px] text-night">0.25 shares of NVDA</p>
            <div className="mt-6 flex items-baseline justify-between text-[15px]">
              <span className="font-bold tabular">0.08 of 0.25 NVDA</span>
              <span className="text-muted tabular">32%</span>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-adire-50" aria-hidden>
              <div className="h-full w-[32%] rounded-full bg-night" />
            </div>
            <p className="mt-6 max-w-[40ch] text-muted">
              Watch your slice of a share fill up. Dividends are reinvested for you, so the share count grows too.
            </p>
          </div>
          <div className="grid gap-4">
            <div className="rounded-[32px] bg-card p-7">
              <p className="font-bold">Autosave</p>
              <p className="mt-1 text-muted">$5 every week, bought for you. Pause or change it any time.</p>
            </div>
            <div className="rounded-[32px] bg-card p-7">
              <p className="font-bold">Lock it away</p>
              <p className="mt-1 text-muted">Choose a date and you can&apos;t dip in before it. Prices can still fall while it&apos;s locked.</p>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- safety

function Safety() {
  const points = [
    {
      title: "Your money never sits with us",
      body: "USDC and stocks stay in your own account or in your circle's onchain ledger. Kolo has no way to withdraw them.",
    },
    {
      title: "Missed payments are handled",
      body: "A deposit covers a missed round. Anyone who falls behind has their own payout held until they catch up.",
    },
    {
      title: "Nothing gets stuck",
      body: "If a stock can't be bought for two weeks, the circle ends and each round's money goes out in USDC, with deposits returned.",
    },
    {
      title: "Small limits while we're new",
      body: "Up to $50 per circle or goal during the beta, and every transaction is public on Basescan.",
    },
  ];
  return (
    <section id="safety" className="scroll-mt-6 bg-night py-20 text-white sm:py-28">
      <Container>
        <h2 className="max-w-[16ch] text-[36px] text-white sm:text-[48px]">Built for trust, like any good ajo.</h2>
        <dl className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
          {points.map((p) => (
            <div key={p.title} className="border-t border-white/15 pt-6">
              <dt className="text-[19px] font-bold">{p.title}</dt>
              <dd className="mt-2 max-w-[46ch] text-white/75">{p.body}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- stocks

function Stocks() {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <h2 className="max-w-[20ch] text-[36px] sm:text-[48px]">{STOCKS.length} US stocks, tokenized by Coinbase.</h2>
        <p className="mt-5 max-w-[52ch] text-[18px] text-muted">
          Each token tracks the price of the company&apos;s share and lives on Base, so it can sit in your account like any
          other token. Tokens don&apos;t carry voting rights.
        </p>
        <ul className="mt-10 flex flex-wrap gap-3">
          {STOCKS.map((s) => (
            <li key={s.token} className="flex items-center gap-3 rounded-full bg-card py-2 pr-5 pl-2">
              <StockMark ticker={s.ticker} size={36} />
              <span className="text-[15px] font-bold">{s.name.replace(/,? Inc\.|,? PBC| Corporation| Corp\.| Platforms| Group/g, "")}</span>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- questions

function Questions() {
  const qs: [string, ReactNode][] = [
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
      "Kolo charges no fees, and with a Kolo account you never pay gas. Each stock purchase includes the exchange's small trading fee, about 0.02% to 0.05%.",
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
  return (
    <section id="questions" className="scroll-mt-6 bg-card py-20 sm:py-28">
      <Container className="grid gap-12 md:grid-cols-[1fr_1.6fr]">
        <h2 className="text-[36px] sm:text-[48px]">Questions</h2>
        <div className="divide-y divide-line">
          {qs.map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[19px] font-bold [&::-webkit-details-marker]:hidden">
                {q}
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-adire-50 text-adire-800 transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-[60ch] text-muted">{a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- final call + footer

function FinalCall({ onStart, pending }: { onStart: () => void; pending: boolean }) {
  return (
    <section className="relative isolate overflow-hidden bg-night">
      <SunriseSky variant="dusk" members={5} turn={2} className="absolute inset-0 -z-10 h-full w-full" />
      <Container className="pt-24 text-center sm:pt-32">
        <h2 className="mx-auto max-w-[16ch] text-[40px] text-white sm:text-[64px]">Your turn in the sun is coming.</h2>
        <p className="mx-auto mt-5 max-w-[40ch] text-[18px] text-white/85">Start a circle with the people you already save with.</p>
        <div className="mt-9">
          <StartButton onClick={onStart} pending={pending}>Start saving</StartButton>
        </div>
      </Container>
      <div className="h-[300px] sm:h-[360px]" aria-hidden />
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-night pb-[max(env(safe-area-inset-bottom),28px)] text-white/70">
      <Container className="grid gap-8 border-t border-white/10 pt-10 text-[14px] md:grid-cols-[1fr_2fr]">
        <div>
          <Wordmark light />
          <p className="mt-3">Built on Base.</p>
        </div>
        <div className="space-y-3">
          <p>
            Tokenized stocks are issued by Coinbase and are only available outside the United States. They track the
            price of the underlying share and don&apos;t carry voting rights. Stocks can go down as well as up. Kolo does
            not pay interest or give investment advice.
          </p>
          <p>
            <Link href="/stats" className="text-white underline-offset-4 hover:underline">Kolo in numbers</Link>
          </p>
        </div>
      </Container>
    </footer>
  );
}
