"use client";

import { useEffect, useState } from "react";
import type { Address } from "viem";
import { Button, Notice, Panel } from "./ui";
import { enableReminders, pushSupport, remindersOn, type PushSupport } from "@/lib/push";

/** Opt-in for "contribution due tomorrow" / "payout arrived" notifications. Hidden once on or unsupported. */
export function Reminders({ address }: { address?: Address }) {
  const [support, setSupport] = useState<PushSupport>("unsupported");
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSupport(pushSupport());
    setOn(remindersOn(address));
  }, [address]);

  if (!address || on || support === "unsupported") return null;

  if (support === "needs-install")
    return (
      <Panel className="mt-4">
        <p className="font-bold">Get reminders before payments are due</p>
        <p className="mt-1 text-[15px] text-muted">
          On iPhone, tap Share, then Add to Home Screen. Open Kolo from there to turn reminders on.
        </p>
      </Panel>
    );

  if (support === "denied")
    return (
      <div className="mt-4">
        <Notice>Notifications are blocked for Kolo. Turn them on in your browser settings to get payment reminders.</Notice>
      </div>
    );

  return (
    <Panel className="mt-4">
      <p className="font-bold">Get reminders before payments are due</p>
      <p className="mt-1 text-[15px] text-muted">We&apos;ll also tell you when a payout lands. No marketing, ever.</p>
      <div className="mt-4">
        <Button
          variant="secondary"
          busy={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await enableReminders(address);
              setOn(true);
            } catch (e) {
              setError((e as Error).message);
              setSupport(pushSupport());
            } finally {
              setBusy(false);
            }
          }}
        >
          Turn on reminders
        </Button>
      </div>
      {error && <p className="mt-2 text-[14px] text-missed">{error}</p>}
    </Panel>
  );
}
