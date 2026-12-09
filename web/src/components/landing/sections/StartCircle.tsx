import { Container, Reveal, SectionTitle } from "./shared";

/** Dashed-border feature card on the dark band: the WhatsApp invite, and the three steps. */
export function StartCircle({ onStart, pending }: { onStart: () => void; pending: boolean }) {
  return (
    <section id="start" className="scroll-mt-20 bg-[#070a1c] py-16 xl:py-[110px]">
      <Container>
        <Reveal className="rounded-[30px] border-[1.5px] border-dashed border-white/22 p-2.5 sm:p-3.5">
          <div className="grid overflow-hidden rounded-[22px] bg-white text-[#0f1330] md:min-h-[360px] md:grid-cols-2 md:items-center dark:bg-[#0d1230] dark:text-[#eef0fb]">
            <div className="relative grid h-full min-h-[260px] place-items-center p-6 sm:p-[30px] md:min-h-[360px]">
              <span aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_60%_at_40%_60%,rgb(255_206_140/0.75),rgb(154_130_192/0.25)_60%,transparent_80%)]" />
              <div
                role="img"
                aria-label="A WhatsApp message with a Kolo invite link: Yaba Girls Ajo, $5 weekly, 4 spots, NVDA and AAPL"
                className="relative max-w-[330px] rounded-[12px_12px_12px_4px] bg-[#dcf8c6] px-3 py-2.5 text-[14px] text-[#111] shadow-[0_6px_18px_-8px_rgb(0_0_0/0.4)] dark:bg-[#0b6b57] dark:text-white"
              >
                <span className="text-[12px] opacity-70">Yaba Girls 💛</span>
                <br />
                Ladies, our ajo is on Kolo now 👇🏾
                <span className="mt-2 block overflow-hidden rounded-lg bg-black/6">
                  <b className="block px-2.5 pt-2 pb-0.5 text-[13px] font-semibold">Yaba Girls Ajo · $5 weekly</b>
                  <span className="block px-2.5 pb-2 text-[12px] opacity-70">kolo.app/c/12 · 4 spots · NVDA + AAPL</span>
                </span>
              </div>
            </div>
            <div className="px-6 pt-2 pb-8 sm:px-8 md:py-11 md:pr-12 md:pl-2.5">
              <SectionTitle className="!text-[30px] text-[#0f1330] sm:!text-[36px] xl:!text-[44px] dark:text-[#eef0fb]">
                Start a circle in your WhatsApp group
              </SectionTitle>
              <ol className="mt-[18px] mb-[22px] grid list-decimal gap-2 pl-5 text-[#5b6180] marker:text-[#8a8fa8] dark:text-[#9aa0bf]">
                <li>
                  <b className="font-semibold text-[#0f1330] dark:text-[#eef0fb]">Set it up.</b> How much, how often, and which stocks the pot buys.
                </li>
                <li>
                  <b className="font-semibold text-[#0f1330] dark:text-[#eef0fb]">Share the link.</b> Friends join with two taps and a deposit of one round.
                </li>
                <li>
                  <b className="font-semibold text-[#0f1330] dark:text-[#eef0fb]">Take turns.</b> Each round&apos;s pot is bought as stocks and sent to that member.
                </li>
              </ol>
              <button
                type="button"
                onClick={onStart}
                disabled={pending}
                className="inline-flex items-center gap-2 rounded-full bg-[#3442b4] px-[22px] py-[13px] text-[15px] font-semibold text-white transition-opacity hover:opacity-92 disabled:opacity-70 dark:bg-[#5b68f0]"
              >
                Start a circle <span aria-hidden>→</span>
              </button>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
