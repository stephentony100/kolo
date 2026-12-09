"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { SkyCard } from "@/components/SkyCard";
import { Wordmark } from "@/components/Wordmark";
import { Button, Panel } from "@/components/ui";
import { ONBOARDED_KEY } from "@/hooks/useKolo";
import { safeNextPath } from "@/lib/redirect";

export default function OnboardingPage() {
  return (
    <Suspense>
      <Onboarding />
    </Suspense>
  );
}

const TITLES = ["Before you start", "What you're saving into"] as const;

function Onboarding() {
  const router = useRouter();
  const next = useSearchParams().get("next") ?? "/deposit";
  const [step, setStep] = useState<0 | 1>(0);
  const [eligible, setEligible] = useState(false);

  function finish() {
    try {
      localStorage.setItem(ONBOARDED_KEY, "1");
    } catch {}
    router.push(safeNextPath(next));
  }

  return (
    <AppShell>
      {/* Phone: a short sky with the step title, then the step. Tablet and up: sky left, step right. */}
      <div className="mt-2 grid gap-5 md:mt-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-stretch md:gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <SkyCard className="flex min-h-[200px] flex-col justify-end md:min-h-[540px] md:justify-between">
          <div className="hidden px-6 pt-5 md:block">
            <Wordmark light />
          </div>
          <div className="px-6 pb-14 md:pb-20">
            <p className="text-[13px] font-medium text-white/80">Step {step + 1} of 2</p>
            <div className="mt-2 flex gap-1.5" aria-hidden>
              {[0, 1].map((i) => (
                <i key={i} className={`h-1 w-8 rounded-full transition-colors duration-200 ${i <= step ? "bg-white" : "bg-white/30"}`} />
              ))}
            </div>
            <h1 className="mt-4 text-[30px] leading-[1.08] font-semibold tracking-[-0.045em] text-white md:text-[40px]">{TITLES[step]}</h1>
          </div>
        </SkyCard>

        <div className="flex min-w-0 flex-col md:justify-center md:py-4">
          {step === 0 ? (
            <>
              <Panel className="space-y-3 text-[16px]">
                <p>
                  The stocks you save into are <b>tokenized stocks issued by Coinbase</b>. They&apos;re only available to
                  people in eligible countries <b>outside the United States</b>.
                </p>
                <p className="text-muted">
                  Kolo never holds your money. Your USDC and stocks stay in your own account, and our contracts only move
                  them the way your circle agreed.
                </p>
              </Panel>
              <label
                className={`mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4 text-[16px] transition-colors duration-150 ${
                  eligible ? "border-accent" : "border-line hover:bg-bg2"
                }`}
              >
                <input
                  type="checkbox"
                  checked={eligible}
                  onChange={(e) => setEligible(e.target.checked)}
                  className="mt-0.5 size-5 shrink-0 accent-[var(--k-accent)]"
                />
                <span>I&apos;m not a US person and I live in a country where Coinbase tokenized stocks are available.</span>
              </label>
              <div className="mt-6">
                <Button disabled={!eligible} onClick={() => setStep(1)}>
                  Continue
                </Button>
              </div>
            </>
          ) : (
            <>
              <Panel className="divide-y divide-line2 !py-1 text-[16px]">
                <div className="py-4">
                  <p className="font-semibold">A tokenized stock tracks a real share</p>
                  <p className="mt-1 text-muted">
                    Each token follows the price of a US company&apos;s stock, like Apple or NVIDIA. It lives on Base, so it
                    can sit in your account and move like any other token.
                  </p>
                </div>
                <div className="py-4">
                  <p className="font-semibold">Dividends are reinvested for you</p>
                  <p className="mt-1 text-muted">
                    Instead of paying cash, Coinbase increases how many shares each token is worth. You&apos;ll see your
                    share count grow.
                  </p>
                </div>
                <div className="py-4">
                  <p className="font-semibold">The price moves</p>
                  <p className="mt-1 text-muted">
                    Stocks can go down as well as up. Kolo doesn&apos;t pay interest or promise returns, and tokens don&apos;t
                    come with voting rights.
                  </p>
                </div>
              </Panel>
              <div className="mt-6">
                <Button onClick={finish}>Got it</Button>
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
