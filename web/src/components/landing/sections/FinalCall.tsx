import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { Container } from "./shared";

/** The closing sky band: sunrise in light mode; in dark the sun sets and the stars come out. */
export function FinalCall({ onStart, pending }: { onStart: () => void; pending: boolean }) {
  return (
    <section className="k-final relative isolate mx-3 mt-5 mb-5 grid min-h-[420px] place-items-center overflow-hidden rounded-[28px] text-center text-white sm:mx-5 xl:min-h-[460px]">
      <div aria-hidden className="k-final-day absolute inset-0 -z-10" />
      <div aria-hidden className="k-final-night absolute inset-0 -z-10" />
      <div aria-hidden className="k-final-stars absolute inset-0 -z-10" />
      <div aria-hidden className="k-final-sun absolute -z-10" />
      <div className="px-5 pt-20 pb-[120px]">
        <h2 className="text-[38px] leading-[1.02] font-semibold tracking-[-0.05em] text-white sm:text-[52px] xl:text-[68px]">
          Your turn in the sun
          <br />
          is coming.
        </h2>
        <p className="mx-auto mt-[18px] max-w-[40ch] text-[18px] text-white/85">Start a circle with the people you already save with.</p>
        <button
          type="button"
          onClick={onStart}
          disabled={pending}
          className="mt-[30px] rounded-full bg-white px-6 py-[15px] text-[16px] font-semibold text-[#0b0f2e] shadow-[0_12px_40px_-10px_rgb(0_0_0/0.45)] transition-transform active:scale-[0.98] disabled:opacity-70"
        >
          {pending ? "Opening Face ID…" : "Start saving"}
        </button>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="pt-14 pb-[max(env(safe-area-inset-bottom),56px)] text-[14px] text-muted xl:pb-20">
      <Container className="grid gap-8 md:grid-cols-[1fr_2fr] md:gap-10">
        <div>
          <Wordmark />
          <p className="mt-2.5">Built on Base.</p>
        </div>
        <div className="space-y-3">
          <p>
            Tokenized stocks are issued by Coinbase and are only available outside the United States. They track the price of
            the underlying share and don&apos;t carry voting rights. Stocks can go down as well as up. Kolo does not pay interest
            or give investment advice.
          </p>
          <p>
            <Link href="/stats" className="text-ink underline underline-offset-4">
              Kolo in numbers
            </Link>
            <span aria-hidden> · </span>
            <a href="https://x.com/koloonbase" target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">
              @koloonbase on X
            </a>
          </p>
        </div>
      </Container>
    </footer>
  );
}
