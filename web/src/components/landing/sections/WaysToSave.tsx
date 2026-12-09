import type { ReactNode } from "react";
import { GAS_SPONSORED } from "@/lib/chain";
import { Container, Reveal, SectionTitle } from "./shared";

type Card = {
  title: string;
  body: string;
  href: string;
  /** icon colour: light / dark */
  tint: string;
  icon: ReactNode;
  phone?: { bg: string; title: string; tag: string; label: string; value: string; foot: string };
};

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

// Phone-screen colours come from the sky (indigo, lagoon, plum, night, dusk). Never green or red: those mean paid
// and missed, and never gold: that means money arriving.
const CARDS: Card[] = [
  {
    title: "Savings circles",
    body: "Your ajo or esusu, on Kolo. Everyone puts in each round and the pot goes to one member's account as stocks.",
    href: "#start",
    tint: "text-[#3442b4] dark:text-[#8c97ff]",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="12" r="8" strokeDasharray="4 2.4" />
        <circle cx="12" cy="4" r="2.2" fill="currentColor" />
      </svg>
    ),
    phone: { bg: "#3442b4", title: "Yaba Girls Ajo", tag: "Round 2 of 4", label: "In the pot for you", value: "$20.00", foot: "NVDA + AAPL · Mon 8 Dec" },
  },
  {
    title: "Fair-price buying",
    body: "Every purchase must land within 1% of Coinbase's reference price. If it can't, Kolo waits and tells you why.",
    href: "#stocks",
    tint: "text-[#3442b4] dark:text-[#8c97ff]",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
      </svg>
    ),
  },
  {
    title: "Target goals",
    body: "Aim for a slice of a share, like 0.25 NVDA, and watch it fill up between circle payouts.",
    href: "#product",
    tint: "text-[#1f6f9e] dark:text-[#6cb6e3]",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="12" cy="12" r="4.5" />
        <circle cx="12" cy="12" r="1" fill="currentColor" />
      </svg>
    ),
    phone: { bg: "#1f6f9e", title: "Target", tag: "42% there", label: "0.25 share of NVDA", value: "$18.40", foot: "0.105 of 0.25 NVDA" },
  },
  {
    title: "Autosave",
    body: "A few dollars every week or month, bought for you automatically. Pause or change it any time.",
    href: "#product",
    tint: "text-[#7d3f8c] dark:text-[#d39be0]",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" />
      </svg>
    ),
    phone: { bg: "#7d3f8c", title: "Autosave", tag: "Every Monday", label: "Next autosave", value: "$5.00", foot: "Into NVDA · approved for 6 more" },
  },
  {
    title: "Lock it away",
    body: "Pick a date and you can't dip in before it. Prices can still go down while it's locked.",
    href: "#faq",
    tint: "text-ink",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    ),
    phone: { bg: "#151a45", title: "Rainy day", tag: "Locked", label: "Until 6 Jun 2027", value: "$17.10", foot: "AAPL" },
  },
  GAS_SPONSORED
    ? {
        title: "Face ID, no gas",
        body: "Sign up with Face ID or your fingerprint. No seed phrase to lose, and Kolo pays the network fees.",
        href: "#faq",
        tint: "text-[#7a63b0] dark:text-[#b8a6ea]",
        icon: <FaceIdIcon />,
        phone: { bg: "#7a63b0", title: "Confirm", tag: "Network fee $0.00", label: "Pay round 2", value: "$5.00", foot: "Confirm with Face ID" },
      }
    : {
        title: "Face ID sign-up",
        body: "Sign up with Face ID or your fingerprint. No seed phrase to write down or lose.",
        href: "#faq",
        tint: "text-[#7a63b0] dark:text-[#b8a6ea]",
        icon: <FaceIdIcon />,
        phone: { bg: "#7a63b0", title: "Confirm", tag: "One tap", label: "Pay round 2", value: "$5.00", foot: "Confirm with Face ID" },
      },
];

function FaceIdIcon() {
  return (
    <svg viewBox="0 0 24 24" {...stroke}>
      <path d="M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2M17 21h2a2 2 0 0 0 2-2v-2M9 9v1M15 9v1M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0" />
    </svg>
  );
}

/** PiggyVest-style product grid: one card per way to save, each with a phone screen peeking from the bottom. */
export function WaysToSave({ onStart, pending }: { onStart: () => void; pending: boolean }) {
  return (
    <section id="how" className="relative z-[2] scroll-mt-20 rounded-b-[36px] bg-panel pt-20 pb-20 md:rounded-b-[56px] xl:pt-[110px] xl:pb-[100px] dark:bg-[#0b1029]">
      <Container>
        <Reveal>
          <p className="text-[14px] font-semibold text-accent">Why Kolo?</p>
          <SectionTitle className="mt-2">Many ways to save into stocks</SectionTitle>
          <p className="mt-3.5 max-w-[52ch] text-[17px] text-muted xl:text-[18px]">
            Save with your circle or on your own. Every buy is checked against Coinbase&apos;s reference price.
          </p>
        </Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-2 md:gap-5 xl:mt-[52px] xl:grid-cols-3 xl:gap-[22px]">
          {CARDS.map((c, i) => (i === 1 ? <FairPriceCard key={c.title} card={c} /> : <ProductCard key={c.title} card={c} />))}
        </div>
        <Reveal className="mt-11 text-center">
          <button
            type="button"
            onClick={onStart}
            disabled={pending}
            className="inline-flex items-center gap-2.5 rounded-full bg-[#3442b4] px-[22px] py-[13px] text-[15px] font-semibold text-white transition-opacity hover:opacity-92 disabled:opacity-70 dark:bg-[#5b68f0]"
          >
            Start saving
            <span aria-hidden className="grid size-5 place-items-center rounded-full bg-white text-[15px] leading-none text-[#3442b4]">
              +
            </span>
          </button>
        </Reveal>
      </Container>
    </section>
  );
}

function CardText({ card }: { card: Card }) {
  return (
    <>
      <span aria-hidden className={`block size-[30px] ${card.tint}`}>
        {card.icon}
      </span>
      <h3 className="mt-7 text-[21px] font-semibold tracking-[-0.035em]">{card.title}</h3>
      <p className="mt-1.5 max-w-[34ch] text-[14.5px] text-muted">{card.body}</p>
      <a href={card.href} className="mt-3.5 inline-block text-[14px] text-muted transition-colors hover:text-ink">
        Learn more <span aria-hidden>›</span>
        <span className="sr-only"> about {card.title.toLowerCase()}</span>
      </a>
    </>
  );
}

function ProductCard({ card }: { card: Card }) {
  const p = card.phone!;
  return (
    <Reveal as="article" className="relative flex min-h-[400px] flex-col overflow-hidden rounded-[22px] border border-line2 bg-bg px-7 pt-7 xl:min-h-[420px] xl:px-[30px] xl:pt-[30px]">
      <CardText card={card} />
      <div
        aria-hidden
        className="relative mx-auto mt-8 flex min-h-[170px] w-[78%] max-w-[260px] flex-1 flex-col items-center overflow-hidden rounded-t-[30px] border-[7px] border-b-0 border-[#0b0f2e] px-4 pt-3 text-center text-white shadow-[0_20px_40px_-20px_rgb(15_19_48/0.5)] dark:border-[#272d58]"
        style={{ background: p.bg }}
      >
        <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_80%_0%,rgb(255_255_255/0.18),transparent_70%)]" />
        <span className="relative flex w-full items-center justify-between text-[12px]">
          <i className="grid size-[18px] place-items-center rounded-full bg-white/90 text-[11px] font-bold not-italic" style={{ color: p.bg }}>
            ‹
          </i>
          <b className="font-semibold">{p.title}</b>
          <i className="grid size-[18px] place-items-center rounded-full bg-white/90 text-[11px] font-bold not-italic" style={{ color: p.bg }}>
            i
          </i>
        </span>
        <span className="relative mt-3.5 rounded-full bg-white/18 px-2 py-0.5 text-[10px]">{p.tag}</span>
        <small className="relative mt-2 text-[10px] opacity-80">{p.label}</small>
        <strong className="relative text-[28px] leading-[1.1] font-bold tracking-[-0.05em] tabular">{p.value}</strong>
        <span className="relative mt-1.5 rounded-full bg-black/18 px-2 py-0.5 text-[10px]">{p.foot}</span>
      </div>
    </Reveal>
  );
}

/** The featured card: a dusk haze (never gold: that means money arriving) with a buy within 1% floating on it. */
function FairPriceCard({ card }: { card: Card }) {
  return (
    <Reveal
      as="article"
      className="relative flex min-h-[400px] flex-col overflow-hidden rounded-[22px] border border-[#e0daf3] bg-[linear-gradient(180deg,#f6f4fd,#ece8f9)] px-7 pt-7 shadow-[0_24px_60px_-30px_rgb(122_99_176/0.45)] xl:min-h-[420px] xl:px-[30px] xl:pt-[30px] dark:border-[#2c2552] dark:bg-[linear-gradient(180deg,#131130,#1a1640)]"
    >
      <CardText card={card} />
      <span aria-hidden className="absolute inset-x-[-10%] bottom-[-60px] h-[220px] bg-[radial-gradient(50%_60%_at_50%_100%,rgb(154_130_192/0.7),rgb(190_175_230/0.3)_55%,transparent_75%)]" />
      <div
        aria-hidden
        className="relative mx-auto mt-auto mb-11 flex w-[72%] max-w-[260px] flex-col gap-0.5 rounded-2xl bg-[#3442b4] px-4 py-3.5 text-white shadow-[0_20px_40px_-14px_rgb(52_66_180/0.6)]"
      >
        <span className="self-start rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">Within 1% · buying</span>
        <small className="mt-2 text-[11px] opacity-80">Payout bought for</small>
        <strong className="text-[26px] font-bold tracking-[-0.05em] tabular">0.0412 NVDA</strong>
      </div>
    </Reveal>
  );
}
