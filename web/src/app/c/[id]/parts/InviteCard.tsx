"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui";
import { usd } from "@/lib/format";
import { STATUS, type CircleView } from "@/hooks/useKolo";

export function inviteUrl(circle: CircleView) {
  return typeof window !== "undefined" ? `${window.location.origin}/c/${circle.id}` : `/c/${circle.id}`;
}

function inviteText(circle: CircleView, url: string) {
  return `Join my savings circle "${circle.name}" on Kolo. We each put in ${usd(circle.contribution)} and take turns receiving the pot as US stocks: ${url}`;
}

/** Header button: copies the invite link. */
export function CopyInviteButton({ circle }: { circle: CircleView }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="md"
      onClick={async () => {
        await navigator.clipboard.writeText(inviteUrl(circle)).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      <LinkIcon />
      {copied ? "Link copied" : "Copy invite link"}
    </Button>
  );
}

/** The link, a QR code for showing someone in person, and share buttons. */
export function InviteCard({ circle }: { circle: CircleView }) {
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState("");
  const url = inviteUrl(circle);
  const text = inviteText(circle, url);
  const open = circle.status === STATUS.OPEN;

  useEffect(() => {
    QRCode.toString(url, { type: "svg", margin: 2, color: { dark: "#0f1330", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [url]);

  return (
    <section className="rounded-2xl border border-line bg-card p-5 shadow-[var(--k-shadow)]">
      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{open ? "Invite people" : "Invite"}</h2>
      <p className="mt-0.5 text-[13px] text-muted">
        {open
          ? "Send the link to your group. Friends join in two taps."
          : "This circle has started. Share the link to show people how it works."}
      </p>
      <div className="mt-3.5 flex items-center gap-3.5">
        <div
          aria-label="QR code for the invite link"
          role="img"
          className="size-[84px] shrink-0 overflow-hidden rounded-lg border border-line bg-card [&>svg]:block [&>svg]:size-full"
          dangerouslySetInnerHTML={{ __html: qr }}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate rounded-[7px] border border-line bg-bg2 px-2 py-1.5 font-mono text-[12px]">{url.replace(/^https?:\/\//, "")}</p>
          <Button
            variant="secondary"
            size="md"
            className="mt-2"
            onClick={async () => {
              if (navigator.share) await navigator.share({ title: circle.name, text, url }).catch(() => {});
              else {
                await navigator.clipboard.writeText(url).catch(() => {});
                setCopied(true);
              }
            }}
          >
            {copied ? "Link copied" : "More options"}
          </Button>
        </div>
      </div>
      {open && (
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className="mt-3.5 flex w-full items-center justify-center rounded-xl bg-btn px-4 py-3 text-[15px] font-semibold text-btn-ink transition-opacity hover:opacity-92"
        >
          Share on WhatsApp
        </a>
      )}
    </section>
  );
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
    </svg>
  );
}
