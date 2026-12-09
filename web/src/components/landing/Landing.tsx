"use client";

import { Nav } from "./sections/Nav";
import { Hero } from "./sections/Hero";
import { TrustStrip } from "./sections/TrustStrip";
import { WaysToSave } from "./sections/WaysToSave";
import { StocksBand } from "./sections/StocksBand";
import { ProductFrame } from "./sections/ProductFrame";
import { StartCircle } from "./sections/StartCircle";
import { TrustCards } from "./sections/TrustCards";
import { BuiltWith } from "./sections/BuiltWith";
import { Faq } from "./sections/Faq";
import { FinalCall, Footer } from "./sections/FinalCall";

/**
 * Landing page for signed-out visitors (spec §5, mockup `landing.html`). The hero is the live Lagos sky; the middle
 * follows PiggyVest's structure (trust strip, product grid, dark feature band, framed product shot, dashed feature
 * card, card grid, "Built with" strip) with Kolo's own words and the real product's UI. No testimonials, no invented
 * numbers, and "Built with" never implies endorsement.
 */
export function Landing({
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
  return (
    <div className="overflow-x-clip bg-bg text-ink">
      <Nav onOpen={onStart} pending={pending} />
      <main>
        <Hero onStart={onStart} onExistingWallet={onExistingWallet} pending={pending} error={error} />
        <TrustStrip />
        <WaysToSave onStart={onStart} pending={pending} />
        <StocksBand />
        <ProductFrame />
        <StartCircle onStart={onStart} pending={pending} />
        <TrustCards />
        <BuiltWith />
        <Faq />
        <FinalCall onStart={onStart} pending={pending} />
      </main>
      <Footer />
    </div>
  );
}
