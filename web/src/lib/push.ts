"use client";

import type { Address } from "viem";
import { AGENT_URL, agentFetch } from "./chain";

export type PushSupport = "unsupported" | "needs-install" | "denied" | "default" | "granted";

/** iOS only delivers web push to an installed (Home Screen) PWA. */
function isIosBrowserTab(): boolean {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  return ios && !standalone;
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined" || !AGENT_URL) return "unsupported";
  if (isIosBrowserTab()) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return Notification.permission as PushSupport;
}

function urlBase64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Ask permission, subscribe this browser, and register it with the agent for `address`. */
export async function enableReminders(address: Address): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. You can turn them on in your browser settings.");
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const unavailable = () => {
    throw new Error("Reminders aren't available right now.");
  };
  const { publicKey } = await agentFetch("/push/key")
    .then((r) => r.json())
    .catch(unavailable);
  if (!publicKey) unavailable();
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
  const res = await agentFetch("/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address, subscription: sub.toJSON() }),
  }).catch(unavailable);
  if (!res.ok) throw new Error("Couldn't turn on reminders. Try again.");
  try {
    localStorage.setItem(`kolo.push.${address.toLowerCase()}`, "1");
  } catch {}
}

export function remindersOn(address?: Address): boolean {
  if (!address || typeof window === "undefined") return false;
  try {
    return localStorage.getItem(`kolo.push.${address.toLowerCase()}`) === "1" && Notification.permission === "granted";
  } catch {
    return false;
  }
}
