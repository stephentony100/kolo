import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import { cookieToInitialState } from "wagmi";
import { APP_NAME } from "@kolo/shared";
import { wagmiConfig } from "@/lib/wagmi";
import { THEME_BOOT_SCRIPT, THEME_COOKIE, parseThemePref } from "@/lib/theme";
import { Providers } from "./providers";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${APP_NAME} — save into US stocks, together`, template: `%s · ${APP_NAME}` },
  description:
    "Savings circles (ajo, esusu) and personal goals that buy tokenized US stocks on Base. Stocks can go down as well as up.",
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  // Link previews on X, WhatsApp and Telegram.
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_ORIGIN ?? "https://usekolo.xyz"),
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: `${APP_NAME}: your ajo, but the pot pays out in US stocks`,
    description: "Save USDC with your people on Base. On your turn, the pot arrives as tokenized US stocks issued by Coinbase.",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Kolo is live on Base: your ajo, but the pot pays out in US stocks." }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@koloonbase",
    title: `${APP_NAME}: your ajo, but the pot pays out in US stocks`,
    description: "Save USDC with your people on Base. On your turn, the pot arrives as tokenized US stocks issued by Coinbase.",
    images: ["/og.jpg"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#070a1c" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialState = cookieToInitialState(wagmiConfig, (await headers()).get("cookie"));
  // An explicit choice renders on the server; "system" is resolved by the boot script before first paint.
  const pref = parseThemePref((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable}`}
      data-theme={pref === "system" ? undefined : pref}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <Providers initialState={initialState}>{children}</Providers>
      </body>
    </html>
  );
}
