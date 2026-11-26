import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Young_Serif, Atkinson_Hyperlegible } from "next/font/google";
import { cookieToInitialState } from "wagmi";
import { APP_NAME } from "@kolo/shared";
import { wagmiConfig } from "@/lib/wagmi";
import { Providers } from "./providers";
import "./globals.css";

const youngSerif = Young_Serif({ subsets: ["latin"], weight: "400", variable: "--font-young-serif", display: "swap" });
const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${APP_NAME} — save into US stocks, together`, template: `%s · ${APP_NAME}` },
  description:
    "Savings circles (ajo, esusu) and personal goals that buy tokenized US stocks on Base. Stocks can go down as well as up.",
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#151a45",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialState = cookieToInitialState(wagmiConfig, (await headers()).get("cookie"));
  return (
    <html lang="en" className={`${youngSerif.variable} ${atkinson.variable}`}>
      <body>
        <Providers initialState={initialState}>{children}</Providers>
      </body>
    </html>
  );
}
