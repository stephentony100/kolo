"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button, ButtonLink, Eyebrow, ListPanel, Notice, Panel } from "@/components/ui";
import { useKoloAuth } from "@/lib/auth";
import { useUsdcBalance } from "@/hooks/useKolo";
import { usd } from "@/lib/format";

const STEPS = [
  "In Binance, Bybit or your exchange, open Withdraw and choose USDC.",
  "Paste your Kolo address, or scan the QR code.",
  "Set the network to Base. Check it twice.",
  "Send a small amount first if it's your first time.",
];

export default function DepositPage() {
  const auth = useKoloAuth();
  const address = auth.address;
  const { data: balance } = useUsdcBalance(address);
  const [qr, setQr] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const first = useRef<bigint | undefined>(undefined);
  const [arrived, setArrived] = useState<bigint>(0n);

  useEffect(() => {
    if (!address) return;
    // The QR keeps its own white quiet zone so it scans in dark mode too.
    QRCode.toString(address, { type: "svg", margin: 2, color: { dark: "#0f1330", light: "#ffffff" } }).then(setQr);
  }, [address]);

  // Detect money arriving while this screen is open.
  useEffect(() => {
    if (balance === undefined) return;
    if (first.current === undefined) first.current = balance;
    else if (balance > first.current) setArrived(balance - first.current);
  }, [balance]);

  async function copy() {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (auth.status === "signed-out")
    return (
      <AppShell back="/">
        <Panel className="mt-10 text-center md:mx-auto md:max-w-md">
          <p className="text-muted">Create an account first to get your deposit address.</p>
          <div className="mt-5">
            <ButtonLink href="/">Create account</ButtonLink>
          </div>
        </Panel>
      </AppShell>
    );

  return (
    <AppShell
      back="/"
      header={
        <PageHeader eyebrow="Add money" title="Add USDC">
          <p className="mt-2 text-muted">Send USDC to your Kolo address. It shows up here in a few seconds.</p>
        </PageHeader>
      }
    >
      {/* Phone: balance, address, then the steps. Desktop: balance and steps on the left, the address card pinned right. */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px] xl:grid-rows-[auto_1fr] xl:items-start xl:gap-6">
        <div className="flex min-w-0 flex-col gap-4 xl:col-start-1 xl:row-start-1">
          <Panel>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-muted">Your balance</span>
              <span className="text-[32px] leading-none font-semibold tracking-[-0.05em] tabular" aria-live="polite">
                {usd(balance)}
              </span>
            </div>
          </Panel>

          {arrived > 0n && (
            <section className="rounded-2xl border border-gold-line bg-gold-50 p-5" role="status">
              <p className="text-[17px] font-semibold tracking-[-0.02em] text-gold-ink">
                <span className="tabular">{usd(arrived)}</span> USDC arrived.
              </p>
              <p className="mt-0.5 text-[14px] text-ink">You&apos;re ready to make your first contribution.</p>
              <ButtonLink href="/" className="mt-4">
                Go to my circles
              </ButtonLink>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-8 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <Panel>
            <Eyebrow>Your Kolo address · Base</Eyebrow>
            <div
              className="mx-auto mt-4 w-[200px] overflow-hidden rounded-xl border border-line [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
              role="img"
              aria-label="QR code of your deposit address"
              dangerouslySetInnerHTML={{ __html: qr }}
            />
            <p className="mt-4 rounded-lg border border-line bg-bg2 px-3 py-2.5 text-center font-mono text-[13px] break-all">{address}</p>
            <div className="mt-3">
              <Button variant="secondary" onClick={copy}>
                {copied ? "Copied" : "Copy address"}
              </Button>
            </div>
          </Panel>
          <Notice tone="warn">
            <b>Only send USDC on the Base network.</b> USDC sent on another network (like Ethereum, BNB Chain or Tron)
            won&apos;t arrive and can be lost.
          </Notice>
        </aside>

        <div className="flex min-w-0 flex-col gap-4 xl:col-start-1 xl:row-start-2">
          <ListPanel title="How to send from an exchange">
            <ol className="px-5 py-4">
              {STEPS.map((t, i) => (
                <li key={t} className="relative flex gap-3.5 pb-5 last:pb-0">
                  {i < STEPS.length - 1 && <span aria-hidden className="absolute top-8 bottom-1 left-[13px] w-px bg-line" />}
                  <span className="relative grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{t}</span>
                </li>
              ))}
            </ol>
          </ListPanel>
          <p className="px-1 text-[15px] text-muted">
            Buying from a P2P seller? Give them this address and ask for USDC on Base. Your circle organizer can also send
            you USDC from inside Kolo to help with your first contribution.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
