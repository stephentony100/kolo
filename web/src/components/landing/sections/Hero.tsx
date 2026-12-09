"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useTheme } from "@/lib/useTheme";
import { readSkyEnv, skyTier } from "@/lib/sky";
import { GAS_SPONSORED } from "@/lib/chain";
import { Container } from "./shared";

const SkyScene = dynamic(() => import("../SkyScene"), { ssr: false });

export function Hero({
  onStart,
  onExistingWallet,
  pending,
  error,
}: {
  onStart: () => void;
  onExistingWallet: () => void;
  pending: boolean;
  error?: string | null;
}) {
  const ticks = ["Face ID sign-up", "No seed phrase", ...(GAS_SPONSORED ? ["No gas fees"] : [])];
  return (
    <header id="top" className="relative isolate flex min-h-[max(100svh,680px)] overflow-hidden bg-[#05071c] text-white md:min-h-[max(100vh,720px)]">
      <HeroSky />
      <div aria-hidden className="k-hero-scrim pointer-events-none absolute inset-0 -z-10" />
      <div aria-hidden className="k-hero-fade pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[120px]" />

      <Container className="relative pt-[calc(max(env(safe-area-inset-top),16px)+92px)] pb-28 md:pt-[19vh] xl:pt-[21vh]">
        <div className="max-w-[640px]">
          <p className="font-mono text-[12px] tracking-[0.1em] text-white/80 uppercase [text-shadow:0_1px_12px_rgb(10_12_40/0.5)]">
            Savings circles on Base
          </p>
          <h1 className="mt-3.5 text-[42px] leading-[0.98] font-semibold tracking-[-0.055em] text-white [text-shadow:0_2px_30px_rgb(10_12_40/0.35)] sm:text-[56px] xl:text-[80px] xl:leading-[0.97]">
            Save with your people. Get paid in US stocks.
          </h1>
          <p className="mt-5 max-w-[46ch] text-[17px] leading-[1.5] text-white/90 [text-shadow:0_1px_18px_rgb(10_12_40/0.55)] sm:text-[18px]">
            Kolo is your ajo, on Base. Everyone puts in a little each week, and when it&apos;s your turn the pot arrives as
            shares of companies like NVIDIA and Apple.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-2.5 xl:mt-8">
            <button
              type="button"
              onClick={onStart}
              disabled={pending}
              className="rounded-full bg-white px-6 py-[15px] text-[16px] font-semibold text-[#0b0f2e] shadow-[0_12px_40px_-10px_rgb(0_0_0/0.5)] transition-transform active:scale-[0.98] disabled:opacity-70"
            >
              {pending ? "Opening Face ID…" : "Start saving"}
            </button>
            <button
              type="button"
              onClick={onExistingWallet}
              disabled={pending}
              className="rounded-full border border-white/30 bg-[rgb(10_12_40/0.32)] px-[22px] py-[14px] text-[16px] font-medium text-white backdrop-blur-md transition-colors hover:bg-[rgb(10_12_40/0.45)] disabled:opacity-70"
            >
              I already have a wallet
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 inline-block rounded-xl bg-white/95 px-4 py-2 text-[14px] text-[#c2412d]">
              {error}
            </p>
          )}
          <div>
            <ul className="mt-5 inline-flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-[18px] border border-white/15 bg-[rgb(10_12_40/0.42)] px-3.5 py-2 text-[13.5px] font-medium text-white backdrop-blur-md backdrop-saturate-[1.3] sm:rounded-full">
              {ticks.map((t) => (
                <li key={t} className="whitespace-nowrap">
                  <span aria-hidden className="mr-1 text-white/75">
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </header>
  );
}

/**
 * The still is always painted first (CSS background, picked by data-theme). Capable devices then load the live
 * scene once the page is idle and cross-fade it in over the still after its first frame.
 */
function HeroSky() {
  const { resolved } = useTheme();
  const [live, setLive] = useState<false | { force: boolean }>(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const env = readSkyEnv();
    if (skyTier(env) !== "live") return;
    const force = env.override === "live";
    let idle = 0;
    let timer = 0;
    const go = () => setLive({ force });
    // Let the page finish loading and settle first: the still is already showing, and starting WebGL (a large
    // script plus shader compiles) while the page is still hydrating would make it stutter.
    const idleGo = () => {
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(go, { timeout: 3000 });
      else go();
    };
    const start = () => {
      timer = setTimeout(idleGo, force ? 0 : 3500) as unknown as number;
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    // Turning on reduced motion mid-visit drops back to the still.
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      if (mq.matches && !force) {
        setLive(false);
        setShown(false);
      }
    };
    mq.addEventListener("change", onMotion);
    return () => {
      window.removeEventListener("load", start);
      if (idle) window.cancelIdleCallback(idle);
      if (timer) clearTimeout(timer);
      mq.removeEventListener("change", onMotion);
    };
  }, []);

  return (
    <>
      <div aria-hidden className="k-hero-still absolute inset-0 -z-20" />
      {live && (
        <SkyScene
          mode={resolved}
          force={live.force}
          onReady={() => setShown(true)}
          onFail={() => {
            setLive(false);
            setShown(false);
          }}
          className={`absolute inset-0 -z-20 transition-opacity duration-1000 ease-out ${shown ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </>
  );
}
