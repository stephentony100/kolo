# Kolo UI/UX revamp — design

**Date:** 2026-12-06 · **Status:** approved in brainstorming, awaiting spec review
**Mockups (open in Chrome, no server needed):** `2026-12-06-kolo-revamp/landing.html`, `app-screens.html`, `sky-3d.html`

## 1. Goal

Rebuild Kolo's whole interface to the bar of a senior Vercel/Apple product designer, with references from
saaspo.com and PiggyVest's landing structure. The biggest single problem today: every signed-in screen is a
480px phone column (`web/src/components/AppShell.tsx`), so on a laptop Kolo looks like a phone app. Desktop
must be a real desktop layout; phone must stay as good as it is now (people arrive from WhatsApp links).

**Kept:** the "Harmattan sunrise" identity (dawn sky over the Lagos lagoon, gold reserved for money arriving).
**Unchanged:** contracts, agent, every contract call and money path, ERC-8021 Builder Code on every write,
paymaster sponsorship, the ≤2-tap invite join, and the copy rules (no "returns/interest/earn/profit", no
testimonials, no implied endorsement, disclaimers stay).

## 2. Foundations

**Type.** Geist for everything, Geist Mono for small data (addresses, tx links, eyebrows), via `next/font/google`.
Young Serif and Atkinson Hyperlegible are removed. Headlines weight 600 with tight tracking (−4% to −5.5%);
body 15–16px desktop, 16–17px phone (inputs stay ≥16px for iOS). Money is always `tabular-nums`.

**Colour tokens** (CSS variables on `:root` / `[data-theme=dark]`, exposed to Tailwind v4 `@theme`):

| Token | Light | Dark |
|---|---|---|
| bg / bg2 | `#f6f7fb` / `#eef0f6` | `#070a1c` / `#0a0e25` |
| panel | `#ffffff` | `#0d1230` |
| ink / muted / faint | `#0f1330` / `#5b6180` / `#8a8fa8` | `#eef0fb` / `#9aa0bf` / `#6c7293` |
| line / line2 | `#e3e6ef` / `#eef0f5` | `#1b2145` / `#151a3a` |
| accent / accent-soft | `#3442b4` / `#eef0fb` | `#8c97ff` / `#151b45` |
| gold / gold-soft / gold-ink | `#e39a2d` / `#fdf3e1` / `#7a4f0c` | `#f2b14d` / `#251d0e` / `#f6c36e` |
| paid / missed | `#12805a` / `#c2412d` | `#3fcf8e` / `#ff7a66` |
| btn / btn-ink | `#0f1330` / `#fff` | `#eef0fb` / `#0b0f2e` |

Gold only means money arriving (payout, "your turn", "Up next"). Green/red only mean paid/missed.

**Theme.** Light, dark, or Auto (follows the OS; default Auto). Stored in a cookie + `localStorage`; an inline
script in `<head>` sets `data-theme` before paint (no flash). Switch lives in the sidebar (desktop), on the
Account page (phone), and as a moon/sun button in the landing nav. UI colours cross-fade ~400ms; any visible
sky plays its sunset/sunrise (see §3).

**Motion.** UI motion 150–250ms, never blocks input. The sky is the only slow motion. Everything honours
`prefers-reduced-motion` (sky shows a still frame, reveals are instant).

**Stock and partner logos.** Real logos everywhere a stock or partner appears. `StockMark` renders the company's
logo glyph on a brand-coloured tile (inline SVG path map in `web/src/lib/logos.ts`: NVDA, AAPL, TSLA, GOOGL, MSFT,
AMZN, META, INTC, MSTR, CRCL, SNDK, ANT, SPCX). Glyphs from Simple Icons (CC0 brand SVGs) **vendored into the
repo**, never hotlinked; Base (blue square) and Aerodrome from their official assets. MSTR needs the current
Strategy mark from Strategy's press kit before launch.

## 3. The sky (three tiers)

1. **Landing hero — real-time 3D** (`three` + `gsap`, loaded only on `/` via dynamic import, client-only):
   art-directed atmosphere shader (horizon glow on the sun's side, belt of Venus, limb-darkened sun disk,
   lit clouds, stars at night), planar-reflection lagoon with procedural ripples, Lekki–Ikoyi Link Bridge
   (pylon, fanned cables, deck, piers, blinking red aviation light), two-layer Lagos Island skyline with
   setbacks and blinking antennas, windows that switch on building by building, bloom, ACES tone mapping,
   grain + vignette, a faint camera "breathing". Light = sunrise (sun dimmed to a soft harmattan disk).
   Dark = **blue hour** (sun just set, amber ember, city and bridge-cable lights reflected in the water).
   Switching theme plays the sunset/sunrise (~5s, GSAP timeline). Reference: `sky-3d.html`.
   No "members on the sun's arc" overlay (removed by request).
2. **In-app sky moments — lightweight CSS/SVG** (`SkyCard`): the Home balance card, payout-arrived, invite
   page. Same palettes; on theme switch the small sun sets, stars fade in, skyline windows light up.
3. **Fallback — still image** of the 3D scene (light and dark AVIF/PNG, rendered once from the scene and
   committed). Used as the hero's first paint, and permanently for reduced motion, `Save-Data`, low
   `deviceMemory`/cores, or WebGL failure.

**Performance rules:** first paint is the still; WebGL fades in once ready. Phones: reflection target 256–512,
DPR ≤1.5, lighter bloom. Render loop pauses when the hero is off-screen (IntersectionObserver) or the tab is
hidden. Target Lighthouse mobile performance ≥85 on `/`.

## 4. App layout

**Breakpoints.** Phone <768px: today's single column + bottom tab bar (Home, New circle, New goal, Add money).
Tablet 768–1279px: icon-only sidebar, one column with the rail stacked on top. Desktop ≥1280px: full sidebar
(256px), content up to ~1200px, right rail (~320px).

**Sidebar (desktop, Linear-style).** Wordmark → Home → **Circles** section (each circle by name with a status
dot: gold = payment due, grey = waiting; "+" starts one) → **Goals** section (each goal with a progress ring or
lock; "+") → spacer → Add money (primary) → Kolo in numbers → Light/Dark/Auto switch → account row (address,
"Base Account · Face ID"). No separate circles/goals list pages are needed.

**Screens** (reference: `app-screens.html` for Home and Circle):

| Screen | Desktop layout |
|---|---|
| **Home** | Date eyebrow + "Home", New goal / New circle buttons. Main: SkyCard (Saved in stocks, USDC ready, Add money); circles as rows (name, amount·frequency·basket, round segments, status chip, amount); goals as a 2-up grid with progress or lock date. Rail: **Up next** (gold; e.g. "Pay $5 to Yaba Girls Ajo", Pay button, "No gas fees. One Face ID confirmation."), "Your turn is round N", Your stocks (logo, name, shares in mono, value; "Plus $X held in your goals"), Reminders opt-in. |
| **Circle** (`/c/[id]` signed in) | Breadcrumb; name + round chip; meta (amount weekly · members · basket chips with logos); Copy invite link, overflow menu. Main: **Turn order** timeline (done = green ✓, current = indigo, you = gold glow); **Who's paid** grid (members × rounds; Paid / Covered / Not yet / –); **Payouts** (recipient, amount, shares bought, "Fair price ✓", Basescan ↗). Rail: pay card (gold; amount, "2 of 4 have paid · pot so far", Pay, USDC balance), your deposit explainer, invite link + QR, disclaimer. All existing states (open, waiting reason, paid up, held payout, claims, ended early) keep their current logic and copy, restyled. |
| **Invite** (`/c/[id]` signed out) | Split: sky panel with circle details left, Join card right. Phone unchanged (Join pinned above the fold). |
| **Start a circle / goal** | Form left; sticky **live preview** right (the invite card friends will see / the goal's cost, autosave schedule, lock date). Review step ("Check your circle/goal") keeps the split. |
| **Goal** (`/g/[id]`) | Main: value vs put in, progress, holdings, autosave controls. Rail: Add money, Withdraw or "Locked until …". |
| **Add money** | Exchange steps left; address card + QR right. |
| **Account** | Settings sections: Appearance (theme), payouts to collect, approvals, sign out. |
| **Kolo in numbers** | KPI tiles + recent payouts table. |
| **Onboarding** | Split: sky left, steps right. |
| **Stock page**, 404, error | Restyle with new tokens and shell. |

On phone, rail content moves inline at the top ("Up next" first).

## 5. Landing page (`/`, signed-out)

Reference: `landing.html`. Order:

1. **Hero** — the 3D scene full-bleed (≥720px tall). Glass pill nav (wordmark; Ways to save, Stocks, Safety,
   FAQ; theme button; Open app) that turns solid after the hero. Copy left: eyebrow "Savings circles on Base",
   H1 "Save with your people. Get paid in US stocks.", current subtitle, **Start saving** / **I already have a
   wallet**, and a **frosted pill** with ✓ Face ID sign-up · ✓ No seed phrase · ✓ No gas fees (legibility fix
   over bright water). A radial scrim sits behind the copy.
2. **Trust strip** (PiggyVest security band) — gold sun badge with lock, "Your money never sits with us",
   one line, "How Kolo keeps it safe ›".
3. **Ways to save** (PiggyVest product grid) — "Why Kolo?" / "Many ways to save into stocks" / subline; 3×2
   cards, each with icon, title, one line, "Learn more ›" (jumps to the relevant section) and a phone screen
   peeking from the bottom in its own colour: Savings circles, **Fair-price buying** (featured, warm haze +
   floating card), Target goals, Autosave, Lock it away, Face ID no gas. "Start saving +" button. Section has
   rounded bottom corners over the dark band.
4. **Stocks band** (dark; PiggyVest Investify) — "Stocks" pill, "Own a slice of NVIDIA, Apple and 11 more",
   three tall coloured cards with UI inside (stock list with logos and live reference prices; "Within 1% of
   reference price" + market-closed notice; payout arrived + Saved in stocks), captions below.
5. **Product frame on the dark→light boundary** — browser-framed Home screen (follows the theme).
6. **Start a circle** (dark band, dashed-border white card) — WhatsApp invite on a haze left; "Start a circle
   in your WhatsApp group", three steps, "Start a circle →" right.
7. **Built for trust, like any good ajo** — four cards in a 3 + 1 centred grid (missed payments, nothing gets
   stuck, small limits, everyone sees who's paid). No testimonials.
8. **Built with** — logos + names directly on the page background, no card: Base, Coinbase tokenized stocks,
   Chainlink, Aerodrome. (Risk noted: partner logos can read as endorsement; keep label factual; Base-only is
   the safe fallback.)
9. **FAQ** — current six questions, two-column accordion.
10. **Final call** — "Your turn in the sun is coming." sky band (sunrise; sun sets + stars in dark). **Unchanged.**
11. **Footer** — **unchanged.**

Sections reveal (fade + 24px rise) on scroll. All copy is today's copy unless noted.

## 6. Code changes

- `web/src/app/globals.css`: new tokens (light/dark), Geist, utilities (`tabular`), reduced-motion.
- `web/src/app/layout.tsx`: Geist fonts, no-flash theme script, theme cookie read.
- New `web/src/lib/theme.ts` (+ small hook) for Light/Dark/Auto.
- `web/src/components/AppShell.tsx` → shell with `Sidebar`, `MobileTabBar`, optional `rail` slot.
- `web/src/components/ui.tsx`: Button, Panel, Notice, Chip, StockMark (logos) rebuilt on tokens.
- New `SkyCard` (tier 2), `landing/SkyScene` (tier 1, dynamic import of `three`/`gsap`), stills in `web/public/sky/`.
- New `web/src/lib/logos.ts` (inline SVG paths + tile colours for the 13 stocks and the partner marks); Aerodrome's raster mark in `web/public/logos/aerodrome.png`.
- Every page under `web/src/app/` re-laid out per §4; `components/landing/Landing.tsx` rebuilt per §5.
- Dependencies: `three`, `gsap` (web only).
- `RotationRing` is replaced on the circle page by the turn-order timeline; delete it if nothing else uses it.

## 7. Testing

- `pnpm typecheck`, `pnpm test`, `pnpm check:writes` (every write still carries the Builder Code).
- TESTING.md circle + goal walkthroughs on the local fork at 390px, 1024px and 1440px, in light and dark.
- Reduced-motion and WebGL-off paths show the still.
- Lighthouse on `/` (mobile perf ≥85), no theme flash on reload, no horizontal scroll at 390px.

## 8. Schedule (submission Dec 12)

| Day | Work |
|---|---|
| Dec 6–7 | Tokens, fonts, theme, app shell, Home, Circle page, landing hero scene |
| Dec 8 | Remaining screens; landing sections |
| Dec 9 | QA across widths/themes, performance, logo vendoring, stills |
| Dec 10–11 | Demo video on the new UI, submission posts |

Mainnet deploy runs in parallel and is independent of this work (needs the owner's prerequisites; first real
circle Monday Dec 8). **Cut order if late:** stats and stock pages get tokens-only restyle; landing sections
below the hero get a lighter pass. Protected: shell, Home, Circle, invite, 3D hero.
