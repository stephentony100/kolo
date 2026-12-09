"use client";

import { STOCKS } from "@kolo/shared";
import { StockMark } from "@/components/ui";
import { useStocks } from "@/hooks/useKolo";
import { price8 } from "@/lib/format";
import { AppIcon, Container, Reveal, SectionTitle, shortName } from "./shared";

const SHOWN = ["NVDA", "AAPL", "TSLA", "GOOGL"];

/** Dark band: three tall coloured cards with real UI inside, captions underneath. */
export function StocksBand() {
  const { quotes, isLoading } = useStocks();
  const rows = SHOWN.map((t) => quotes.find((q) => q.ticker === t)).filter((q) => q !== undefined);
  return (
    <section id="stocks" className="-mt-14 scroll-mt-20 bg-[#070a1c] pt-[136px] pb-24 text-white xl:pt-[180px] xl:pb-[90px]">
      <Container>
        <Reveal>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[14px] font-semibold text-white">
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
            </svg>
            Stocks
          </span>
          <SectionTitle className="mt-[18px] max-w-[17ch] !text-white">Own a slice of NVIDIA, Apple and {STOCKS.length - 2} more</SectionTitle>
          <p className="mt-3.5 max-w-[50ch] text-[17px] text-white/75">
            Tokenized US stocks issued by Coinbase on Base. Each one tracks its company&apos;s share price and sits in your own
            account. They don&apos;t carry voting rights.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-6 xl:mt-14 xl:grid-cols-3 xl:gap-[22px]">
          <Reveal>
            <div className="grid h-[340px] content-center overflow-hidden rounded-[26px] bg-[#3442b4] p-6 xl:h-[380px] xl:p-[34px]">
              <div className="rounded-[14px] bg-white px-3.5 py-1.5 text-[#0f1330] shadow-[0_18px_40px_-16px_rgb(0_0_0/0.35)]">
                <ul aria-label="Coinbase reference prices">
                  {rows.map((q) => (
                    <li key={q.ticker} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-t border-[#eef0f5] py-2.5 text-[14px] first:border-t-0">
                      <StockMark ticker={q.ticker} size={30} />
                      <b className="font-semibold">{shortName(q.name)}</b>
                      <span className="text-[#5b6180] tabular">
                        {q.price !== undefined ? price8(q.price) : isLoading ? <i className="inline-block h-3.5 w-14 animate-pulse rounded bg-[#eef0f5] align-middle" /> : "—"}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="border-t border-[#eef0f5] py-2 text-[11px] text-[#8a8fa8]">Live Coinbase reference price</p>
              </div>
            </div>
            <h3 className="mt-[22px] text-[17px] font-semibold tracking-[-0.02em] text-white">{STOCKS.length} US stocks</h3>
            <p className="mt-1.5 max-w-[36ch] text-[15px] text-white/72">
              NVIDIA, Apple, Tesla, Alphabet, Microsoft, Amazon, Meta and more. Mix up to four in one circle or goal.
            </p>
          </Reveal>

          <Reveal>
            <div className="grid h-[340px] content-center gap-3.5 overflow-hidden rounded-[26px] bg-[#dfe3fb] p-6 xl:h-[380px] xl:p-[34px]">
              <div className="grid min-w-[220px] gap-0.5 justify-self-center rounded-[14px] bg-[#3442b4] px-[22px] py-5 text-white shadow-[0_18px_40px_-16px_rgb(0_0_0/0.35)]">
                <b className="text-[34px] leading-tight font-semibold tracking-[-0.05em]">Within 1%</b>
                <span className="text-[14px] opacity-85">of the reference price, so it buys</span>
              </div>
              <div className="flex items-start gap-2.5 rounded-[14px] bg-white px-3.5 py-3 text-[13px] text-[#0f1330] shadow-[0_18px_40px_-16px_rgb(0_0_0/0.25)]">
                <svg viewBox="0 0 20 20" className="mt-[2px] size-4 shrink-0 text-[#3442b4]" fill="none" aria-hidden>
                  <path d="M10 3.2 17.4 16H2.6L10 3.2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                  <path d="M10 8.2v3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  <circle cx="10" cy="13.9" r="0.95" fill="currentColor" />
                </svg>
                <span>US market closed. Waiting for a fresh price before buying.</span>
              </div>
            </div>
            <h3 className="mt-[22px] text-[17px] font-semibold tracking-[-0.02em] text-white">A fair price, or no deal</h3>
            <p className="mt-1.5 max-w-[36ch] text-[15px] text-white/72">
              Checked onchain against Coinbase&apos;s Chainlink reference price before every buy. If the market&apos;s closed, it waits.
            </p>
          </Reveal>

          <Reveal className="md:col-span-2 md:mx-auto md:w-[calc(50%-12px)] xl:col-span-1 xl:mx-0 xl:w-auto">
            <div className="grid h-[340px] content-center gap-3.5 overflow-hidden rounded-[26px] bg-[#f3c27a] p-6 xl:h-[380px] xl:p-[34px]">
              <div className="flex gap-3 rounded-[14px] bg-white p-3.5 text-[#0f1330] shadow-[0_18px_40px_-16px_rgb(0_0_0/0.35)]">
                <AppIcon />
                <div>
                  <b className="block text-[14px] font-semibold">Your payout arrived</b>
                  <span className="text-[13px] text-[#5b6180]">$20.00 from round 2 is now 0.066 NVDA and 0.028 AAPL.</span>
                </div>
              </div>
              <div className="rounded-[14px] bg-white p-4 text-[#0f1330] shadow-[0_18px_40px_-16px_rgb(0_0_0/0.35)]">
                <small className="text-[12px] text-[#5b6180]">Saved in stocks</small>
                <strong className="mt-0.5 mb-2.5 block text-[30px] leading-tight font-semibold tracking-[-0.05em] tabular">$142.80</strong>
                <div className="flex gap-[3px]" aria-hidden>
                  <i className="h-[5px] flex-1 rounded-[3px] bg-[#12805a]" />
                  <i className="h-[5px] flex-1 rounded-[3px] bg-[#12805a]" />
                  <i className="h-[5px] flex-1 rounded-[3px] bg-[#e39a2d]" />
                  <i className="h-[5px] flex-1 rounded-[3px] bg-[#e3e6ef]" />
                </div>
              </div>
            </div>
            <h3 className="mt-[22px] text-[17px] font-semibold tracking-[-0.02em] text-white">Straight to your account</h3>
            <p className="mt-1.5 max-w-[36ch] text-[15px] text-white/72">
              Payouts land in your own account as stock tokens, with a Basescan link for every buy.
            </p>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
