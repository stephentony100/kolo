"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Button, Panel } from "@/components/ui";
import { ONBOARDED_KEY } from "@/hooks/useKolo";

export default function OnboardingPage() {
  return (
    <Suspense>
      <Onboarding />
    </Suspense>
  );
}

function Onboarding() {
  const router = useRouter();
  const next = useSearchParams().get("next") ?? "/deposit";
  const [step, setStep] = useState<0 | 1>(0);
  const [eligible, setEligible] = useState(false);

  function finish() {
    try {
      localStorage.setItem(ONBOARDED_KEY, "1");
    } catch {}
    router.push(next.startsWith("/") ? next : "/");
  }

  return (
    <AppShell>
      <p className="mt-4 text-[15px] text-muted">Step {step + 1} of 2</p>
      {step === 0 ? (
        <>
          <h1 className="mt-2 text-[32px] font-extrabold">Before you start</h1>
          <Panel className="mt-5 space-y-3">
            <p>
              The stocks you save into are <b>tokenized stocks issued by Coinbase</b>. They&apos;re only available to
              people in eligible countries <b>outside the United States</b>.
            </p>
            <p className="text-muted">
              Kolo never holds your money. Your USDC and stocks stay in your own account, and our contracts only move
              them the way your circle agreed.
            </p>
          </Panel>
          <label className="mt-5 flex items-start gap-3 rounded-2xl bg-white p-4">
            <input
              type="checkbox"
              checked={eligible}
              onChange={(e) => setEligible(e.target.checked)}
              className="mt-1 size-5 accent-[var(--color-adire-800)]"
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
          <h1 className="mt-2 text-[32px] font-extrabold">What you&apos;re saving into</h1>
          <Panel className="mt-5 space-y-4">
            <div>
              <p className="font-bold">A tokenized stock tracks a real share</p>
              <p className="text-muted">
                Each token follows the price of a US company&apos;s stock, like Apple or NVIDIA. It lives on Base, so it
                can sit in your account and move like any other token.
              </p>
            </div>
            <div>
              <p className="font-bold">Dividends are reinvested for you</p>
              <p className="text-muted">
                Instead of paying cash, Coinbase increases how many shares each token is worth. You&apos;ll see your
                share count grow.
              </p>
            </div>
            <div>
              <p className="font-bold">The price moves</p>
              <p className="text-muted">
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
    </AppShell>
  );
}
