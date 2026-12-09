import { SkyCard } from "@/components/SkyCard";
import { Wordmark } from "@/components/Wordmark";
import { Container, Reveal } from "./shared";

/** A browser-framed Home screen sitting on the dark → light boundary. Built from the app's tokens, so it follows the theme. */
export function ProductFrame() {
  return (
    <section id="product" className="relative z-[3] scroll-mt-20 bg-[linear-gradient(180deg,#070a1c_0,#070a1c_50%,var(--k-bg)_50%)] pb-20 xl:pb-[110px]">
      <Container className="max-w-[1040px]">
        <Reveal>
          <div
            role="img"
            aria-label="Kolo's Home screen: $142.80 saved in stocks, two circles, and a $5 payment up next"
            className="overflow-hidden rounded-[18px] border border-line bg-bg shadow-[0_0_0_6px_rgb(255_255_255/0.06),0_40px_120px_-30px_rgb(52_66_180/0.55)]"
          >
            <div className="flex h-[34px] items-center gap-[7px] border-b border-line bg-panel px-3.5" aria-hidden>
              <i className="size-2.5 rounded-full bg-line" />
              <i className="size-2.5 rounded-full bg-line" />
              <i className="size-2.5 rounded-full bg-line" />
              <span className="mx-auto pr-10 font-mono text-[12px] text-faint">kolo.app</span>
            </div>
            <div aria-hidden className="grid text-[13px] md:min-h-[430px] md:grid-cols-[190px_1fr] xl:grid-cols-[200px_1fr_260px]">
              <div className="hidden border-r border-line bg-panel px-2.5 py-4 md:block">
                <div className="px-2.5 pb-3">
                  <Wordmark className="!text-[18px]" />
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-bg2 px-2.5 py-1.5 font-medium text-ink">Home</div>
                <p className="px-2.5 pt-3.5 pb-1 text-[10px] tracking-[0.08em] text-faint uppercase">Circles</p>
                <div className="flex items-center gap-2 px-2.5 py-1.5 font-medium text-muted">
                  <span className="size-1.5 rounded-full bg-gold" />
                  Yaba Girls Ajo
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1.5 font-medium text-muted">
                  <span className="size-1.5 rounded-full bg-faint" />
                  Office Esusu
                </div>
                <p className="px-2.5 pt-3.5 pb-1 text-[10px] tracking-[0.08em] text-faint uppercase">Goals</p>
                <div className="px-2.5 py-1.5 font-medium text-muted">0.25 share of NVDA</div>
                <div className="px-2.5 py-1.5 font-medium text-muted">Rainy day · AAPL</div>
              </div>

              <div className="grid content-start gap-3.5 p-4 sm:p-5">
                <SkyCard className="min-h-[150px] !rounded-[14px]">
                  <div className="px-5 py-[18px]">
                    <p className="text-white/80">Saved in stocks</p>
                    <p className="mt-1 text-[38px] leading-[1.05] font-semibold tracking-[-0.055em] tabular sm:text-[42px]">$142.80</p>
                    <p className="mt-1.5 text-white/85">
                      Plus <b className="font-semibold">$18.50</b> USDC ready to save
                    </p>
                  </div>
                </SkyCard>
                <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-[var(--k-shadow)]">
                  <p className="border-b border-line2 px-4 py-3 font-semibold">Your circles</p>
                  <FrameRow name="Yaba Girls Ajo" sub="$5 weekly · NVDA + AAPL" segs={["p", "n", "", ""]} status="Round 2 of 4" chip="Due Mon" gold />
                  <FrameRow name="Office Esusu" sub="$10 weekly · NVDA" segs={["", "", "", "", ""]} status="Waiting to start" chip="3 of 5" />
                </div>
                <div className="rounded-2xl border border-gold-line bg-gold-50 p-4 xl:hidden">
                  <p className="text-[11px] font-medium tracking-[0.06em] text-gold-ink uppercase">Up next</p>
                  <p className="mt-1 text-[15px] font-semibold">Pay $5 to Yaba Girls Ajo</p>
                  <p className="text-[12px] text-muted">Due Monday · 2 of 4 have paid</p>
                </div>
              </div>

              <div className="hidden content-start gap-3 py-5 pr-5 xl:grid">
                <div className="rounded-2xl border border-gold-line bg-gold-50 p-4">
                  <p className="text-[11px] font-medium tracking-[0.06em] text-gold-ink uppercase">Up next</p>
                  <p className="mt-1 text-[15px] font-semibold">Pay $5 to Yaba Girls Ajo</p>
                  <p className="text-[12px] text-muted">Due Monday · 2 of 4 have paid</p>
                  <p className="mt-3 rounded-[9px] bg-btn py-2 text-center font-semibold text-btn-ink">Pay $5.00</p>
                </div>
                <div className="rounded-2xl border border-line bg-panel px-4 py-3.5 shadow-[var(--k-shadow)]">
                  <p className="font-semibold">Your turn is round 3</p>
                  <p className="text-[12px] text-muted">Mon 15 Dec · about $20 in NVDA + AAPL</p>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

function FrameRow({ name, sub, segs, status, chip, gold = false }: { name: string; sub: string; segs: string[]; status: string; chip: string; gold?: boolean }) {
  return (
    <div className="grid grid-cols-[1.3fr_1fr_auto] items-center gap-3.5 border-t border-line2 px-4 py-3 first-of-type:border-t-0">
      <div className="min-w-0">
        <p className="truncate font-semibold">{name}</p>
        <p className="truncate text-[12px] text-muted">{sub}</p>
      </div>
      <div>
        <div className="flex gap-[3px]">
          {segs.map((s, i) => (
            <i key={i} className={`h-[5px] flex-1 rounded-[3px] ${s === "p" ? "bg-paid" : s === "n" ? "bg-gold" : "bg-line"}`} />
          ))}
        </div>
        <p className="mt-[5px] text-[11px] text-faint">{status}</p>
      </div>
      <span
        className={`rounded-full border px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap ${gold ? "border-gold-line bg-gold-50 text-gold-ink" : "border-line bg-panel text-muted"}`}
      >
        {chip}
      </span>
    </div>
  );
}
