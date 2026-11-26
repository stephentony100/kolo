"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { AppShell } from "@/components/AppShell";
import { Button, ButtonLink, Notice, Panel } from "@/components/ui";
import { useKoloAuth } from "@/lib/auth";
import { useUsdcBalance } from "@/hooks/useKolo";
import { usd } from "@/lib/format";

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
    QRCode.toString(address, { type: "svg", margin: 0, color: { dark: "#1a2260", light: "#ffffff" } }).then(setQr);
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
        <p className="mt-10 text-center text-muted">Create an account first to get your deposit address.</p>
        <div className="mt-6">
          <ButtonLink href="/">Create account</ButtonLink>
        </div>
      </AppShell>
    );

  return (
    <AppShell back="/">
      <h1 className="mt-2 text-[32px] font-extrabold">Add USDC</h1>
      <p className="mt-2 text-muted">Send USDC to your Kolo address. It shows up here in a few seconds.</p>

      <Panel className="mt-5">
        <div className="flex items-baseline justify-between">
          <span className="text-muted">Your balance</span>
          <span className="font-display text-3xl font-extrabold tabular" aria-live="polite">
            {usd(balance)}
          </span>
        </div>
      </Panel>

      {arrived > 0n && (
        <div className="mt-4 space-y-3">
          <Notice tone="ok">
            <b>{usd(arrived)} USDC arrived.</b> You&apos;re ready to make your first contribution.
          </Notice>
          <ButtonLink href="/">Go to my circles</ButtonLink>
        </div>
      )}

      <Panel className="mt-4">
        <div
          className="mx-auto w-[200px] [&_svg]:h-auto [&_svg]:w-full"
          role="img"
          aria-label="QR code of your deposit address"
          dangerouslySetInnerHTML={{ __html: qr }}
        />
        <p className="mt-5 break-all text-center font-bold tabular text-[15px]">{address}</p>
        <div className="mt-4">
          <Button variant="secondary" onClick={copy}>
            {copied ? "Copied" : "Copy address"}
          </Button>
        </div>
      </Panel>

      <div className="mt-4">
        <Notice tone="warn">
          <b>Only send USDC on the Base network.</b> USDC sent on another network (like Ethereum, BNB Chain or Tron)
          won&apos;t arrive and can be lost.
        </Notice>
      </div>

      <h2 className="mt-8 text-xl font-bold">How to send from an exchange</h2>
      <ol className="mt-3 space-y-3">
        {[
          "In Binance, Bybit or your exchange, open Withdraw and choose USDC.",
          "Paste your Kolo address above, or scan the QR code.",
          "Set the network to Base. Check it twice.",
          "Send a small amount first if it's your first time.",
        ].map((t, i) => (
          <li key={t} className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-adire-100 text-[14px] font-bold text-adire-800">
              {i + 1}
            </span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-[15px] text-muted">
        Buying from a P2P seller? Give them this address and ask for USDC on Base. Your circle organizer can also send
        you USDC from inside Kolo to help with your first contribution.
      </p>
    </AppShell>
  );
}
