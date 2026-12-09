# Kolo UI/UX Revamp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the revamp in `docs/superpowers/specs/2026-12-06-kolo-revamp-design.md`: real desktop layouts, Geist, light/dark themes, the Lagos sky (3D hero, CSS sky cards, stills), PiggyVest-structured landing, real logos.

**Architecture:** Tokens first. The existing Tailwind colour names (`paper`, `card`, `ink`, `muted`, `line`, `night`, `adire-*`, `gold*`, `paid*`, `missed*`) are re-pointed at CSS variables that flip under `[data-theme=dark]`, so every screen becomes theme-aware before it is re-laid out. Then a new shell (sidebar / phone tab bar / right rail), then screens one by one against the mockups, then the landing (3D scene is a client-only dynamic import).

**Tech Stack:** Next 16 (App Router), React 19, Tailwind v4 (`@theme`), wagmi 3, `three` + `gsap` (landing only), `node --test` for unit tests.

**Visual source of truth:** `docs/superpowers/specs/2026-12-06-kolo-revamp/{app-screens,landing,sky-3d}.html`. Where a task says "per mockup", copy structure, spacing and classes from that file.

## Global Constraints

- No changes to `contracts/`, `agent/`, `shared/` pricing, any contract call, `useKoloWrite`/`useKoloAction`, paymaster proxy, or `lib/attribution.ts`. `pnpm check:writes` must stay green.
  - Exception (reviewed): the mainnet-reads fix changed `agent/` to serve the read endpoints `/payouts`, `/payouts/recent` and `/missed`, so the web app reads history from the agent's index and only falls back to chain logs.
- Copy rules: never "returns", "interest", "earn", "profit"; say "tokenized stocks issued by Coinbase"; no testimonials, no implied endorsement; keep every disclaimer.
- Invite join stays ≤2 taps on phone; phone inputs ≥16px.
- Gold = money arriving and payment-due states (Up next, the pay card, the Due chip/dot), per the spec; green/red = paid/missed only.
- Everything honours `prefers-reduced-motion`.
- Logos are vendored (inline SVG paths / files in `web/public`), never hotlinked.
- Breakpoints: phone `<768px` (`md:` off), tablet `md` 768–1279, desktop `xl` ≥1280.
- Work on branch `kolo-revamp`; commit after each task.

## File map

| File | Responsibility |
|---|---|
| `web/src/app/globals.css` | Tokens (light/dark), Tailwind theme mapping, utilities |
| `web/src/app/layout.tsx` | Geist fonts, no-flash theme script |
| `web/src/lib/theme.ts` | Theme preference: read/write/resolve (pure + tiny hook) |
| `web/src/lib/logos.ts` | Ticker → logo path + tile colours; partner marks |
| `web/src/components/ui.tsx` | Button, ButtonLink, Panel, Notice, Chip, StockMark, Row, ActionBar on tokens |
| `web/src/components/shell/Sidebar.tsx` | Desktop/tablet sidebar (circles, goals, add money, theme, account) |
| `web/src/components/shell/MobileTabBar.tsx` | Phone bottom tabs |
| `web/src/components/shell/ThemeSwitch.tsx` | Light/Dark/Auto segmented control |
| `web/src/components/AppShell.tsx` | Composes the above; `rail` slot; page header |
| `web/src/components/SkyCard.tsx` | Tier-2 CSS sky (balance card, payout moments) |
| `web/src/components/landing/SkyScene.tsx` | Tier-1 three.js scene (client only) |
| `web/src/components/landing/Landing.tsx` | Landing sections per spec §5 |
| `web/public/sky/{light,dark}.jpg` | Tier-3 stills |
| `web/test/theme.test.ts`, `web/test/logos.test.ts` | Unit tests |

---

### Task 1: Tokens, Geist, theme preference

**Files:** Modify `web/src/app/globals.css`, `web/src/app/layout.tsx`. Create `web/src/lib/theme.ts`, `web/test/theme.test.ts`.

**Interfaces — Produces:**
- `type ThemePref = "light" | "dark" | "system"`
- `resolveTheme(pref: ThemePref, systemDark: boolean): "light" | "dark"`
- `parseThemePref(v: string | null | undefined): ThemePref` (unknown → `"system"`)
- `THEME_COOKIE = "kolo-theme"`
- `useTheme(): { pref: ThemePref; resolved: "light" | "dark"; setPref(p: ThemePref): void }` — writes cookie + localStorage, sets `document.documentElement.dataset.theme`, dispatches `window` event `"kolo:theme"` with `detail: "light" | "dark"` (the 3D scene and SkyCards listen).
- CSS variables `--k-*` and Tailwind colours: `bg`, `bg2`, `paper` (=bg), `card`/`panel`, `ink`, `muted`, `faint`, `line`, `line2`, `accent`, `accent-soft`, `night` (=ink), `btn`, `btn-ink`, `gold`, `gold-50`, `gold-ink`, `gold-line`, `paid`, `paid-50`, `missed`, `missed-50`, `haze-50` (=gold-50), `adire-50` (=accent-soft), `adire-100`, `adire-300`, `adire-600` (=accent), `adire-800` (=accent), `adire-900`.

- [ ] **Step 1: failing test** `web/test/theme.test.ts`

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseThemePref, resolveTheme } from "../src/lib/theme.ts";

test("explicit preference wins over the system", () => {
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});
test("system follows the OS", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
});
test("unknown stored values fall back to system", () => {
  assert.equal(parseThemePref("dark"), "dark");
  assert.equal(parseThemePref("purple"), "system");
  assert.equal(parseThemePref(undefined), "system");
});
```

- [ ] **Step 2:** `cd web && pnpm test` → FAIL (module not found).
- [ ] **Step 3:** implement `theme.ts` (pure functions + `useTheme` using `useSyncExternalStore` on the `kolo:theme` event and `matchMedia('(prefers-color-scheme: dark)')`).
- [ ] **Step 4:** globals.css: replace the `@theme` colour block with variables defined on `:root` and `[data-theme=dark]` (values from spec §2 table), map Tailwind names via `@theme inline { --color-card: var(--k-panel); … }`, `--font-sans`/`--font-display`/`--font-mono` → Geist variables; `body` uses `--k-bg`; transition `background-color,color,border-color .4s` on `body`; keep `tabular`; re-define `@utility sky` with the dawn gradient (unchanged colours, it is always a sky).
- [ ] **Step 5:** layout.tsx: `Geist`, `Geist_Mono` from `next/font/google`; read `kolo-theme` cookie server-side; render `<html data-theme={cookie resolved or omitted}>`; inline `<script>` in `<head>` that resolves `system` via `matchMedia` before paint; `themeColor` array for light/dark.
- [ ] **Step 6:** `pnpm test && pnpm typecheck` → PASS. Load `/` and `/stats` locally, toggle `document.documentElement.dataset.theme='dark'` in devtools: no white cards left on screens not yet re-laid out except literal `bg-white` (fixed per screen later).
- [ ] **Step 7:** commit `Web: theme tokens, Geist, light/dark preference`.

### Task 2: Logos + UI primitives

**Files:** Create `web/src/lib/logos.ts`, `web/test/logos.test.ts`, `web/public/logos/aerodrome.png`. Modify `web/src/components/ui.tsx`.

**Interfaces — Produces:**
- `STOCK_LOGOS: Record<string, { d: string; bg: string; fg: string }>` for all 13 tickers in `@kolo/shared` `STOCKS`.
- `PARTNER_LOGOS = { coinbase: string, chainlink: string }` (SVG path d).
- `StockMark({ ticker, size = 32 })` renders logo tile (rounded-[28%]), falls back to the ticker monogram.
- `Chip({ tone?: "neutral" | "gold" | "paid" | "missed" | "accent", children })`.
- `Button` variants `primary | secondary | quiet` keep their API; add `size?: "md" | "lg"` (`lg` = current full-width phone CTA, default stays `lg` so existing call sites look right).
- `Panel` keeps API (now `rounded-2xl bg-card border border-line shadow-[var(--k-shadow)]`).

- [ ] **Step 1: failing test**

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { STOCKS } from "@kolo/shared";
import { STOCK_LOGOS } from "../src/lib/logos.ts";

test("every supported stock has a logo", () => {
  for (const s of STOCKS) assert.ok(STOCK_LOGOS[s.ticker]?.d.startsWith("M"), s.ticker);
});
```

- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** generate `logos.ts` from Simple Icons SVGs (nvidia, apple, tesla, google, microsoft, amazon, meta, intel, microstrategy, circle, sandisk, anthropic, spacex; coinbase, chainlink) with the tile colours in `docs/.../landing.html` (`add_logos.py` table). Copy `aerodrome.png`.
- [ ] **Step 4:** rewrite `ui.tsx` primitives on tokens (no `bg-white`, no `font-display` serif assumptions); `ActionBar` max width follows the shell (`md:hidden` sticky bar on phone; on ≥md the action renders inline in the rail, see Task 4).
- [ ] **Step 5:** `pnpm test && pnpm typecheck` → PASS. Commit `Web: real stock and partner logos, primitives on tokens`.

### Task 3: App shell (sidebar, phone tabs, rail)

**Files:** Create `web/src/components/shell/{Sidebar,MobileTabBar,ThemeSwitch}.tsx`. Modify `web/src/components/AppShell.tsx`.

**Interfaces:**
- Consumes `useTheme`, `useMyCircleIds`, `useCircle`, `useMyGoalIds`, `useGoals`, `useKoloAuth`, `StockMark`.
- Produces `AppShell({ children, title?, back?, eyebrow?, actions?, rail? })`:
  - phone: current header (wordmark or back), content, `MobileTabBar` (Home, New circle, New goal, Add money).
  - `md`+: `grid-cols-[72px_1fr]` (icon sidebar) and `xl`: `grid-cols-[256px_1fr]`; content `max-w-[1200px] px-8 py-7`; page header row (eyebrow, `h1` 28px/600/-0.045em, `actions` right); when `rail` is given: `xl:grid-cols-[minmax(0,1fr)_320px] gap-6`, rail renders first on phone/tablet.
- Sidebar per mockup: wordmark (Geist 700, gold dot), Home, CIRCLES (name, gold dot if a payment is due within 2 days, grey if open/waiting; "+" → `/circles/new`), GOALS (progress ring from `targetProgress`, lock icon if locked; "+" → `/goals/new`), spacer, Add money (btn), Kolo in numbers, ThemeSwitch, account row (`shortAddress`, link `/account`). Signed-out: wordmark only.

- [ ] Steps: implement; verify at 390/1024/1440 on `pnpm demo` (signed in with a circle and a goal); `pnpm typecheck`; commit `Web: desktop shell with sidebar, rail and phone tab bar`.

### Task 4: SkyCard + Home

**Files:** Create `web/src/components/SkyCard.tsx`. Modify `web/src/app/page.tsx`, `web/src/components/Reminders.tsx`.

- `SkyCard({ children, className? })`: layered day/night gradients, sun that sets (translateY + fade, 2.6s) when `[data-theme=dark]`, stars, CSS skyline with windows that light in dark, grain; copy from `app-screens.html` `.sky` rules into globals.css `@utility`/component CSS.
- Home per `app-screens.html#home`: header (date eyebrow, "Home", New goal / New circle), main = SkyCard balance + circles rows (round segments from `nextRound/rounds`, chip "Due {day}" gold when due <2 days) + goals 2-up grid; rail = Up next (gold; the earliest unpaid due contribution, else your next payout turn, else "Start a circle" prompt), "Your turn is round N" when known, Your stocks, Reminders. Keep claims notice, empty states, onboarding redirect, `Kolo in numbers` link (now in sidebar on desktop; keep at bottom on phone).
- [ ] Verify with `pnpm demo` both themes at 3 widths; `pnpm typecheck`; commit `Web: Home on the new shell`.

### Task 5: Circle page + invite

**Files:** Modify `web/src/app/c/[id]/CircleScreen.tsx` (split into `web/src/app/c/[id]/parts/{TurnOrder,WhoPaid,Payouts,PayCard,InviteCard}.tsx` if it passes ~400 lines).
- Signed-in member per `app-screens.html#circle`: header (breadcrumb, name, round chip, meta with basket chips + logos, Copy invite link); main = Turn order, Who's paid grid (from `paidMask` per member/round, `missed`/deposit cover → "Covered"), Payouts (existing `usePayouts`, Basescan link); rail = PayCard (existing contribute action/state machine untouched), deposit explainer, invite + QR (existing `qrcode`), disclaimer. All existing notices/states preserved.
- Signed-out / not a member (invite): `md+` split (sky panel left with circle facts, Join card right); phone unchanged with `ActionBar`.
- [ ] Run TESTING.md circle walkthrough (join, pay, missed → covered, payout, close) at 390 + 1440, both themes; commit `Web: circle page and invite on the new layout`.

### Task 6: Create flows, goal page, add money, account, stats, stock, onboarding, 404/error

**Files:** `web/src/app/circles/new/page.tsx`, `goals/new/page.tsx`, `g/[id]/page.tsx`, `deposit/page.tsx`, `account/page.tsx`, `stats/page.tsx`, `stocks/[ticker]/page.tsx`, `onboarding/page.tsx`, `error.tsx`, `not-found.tsx`, `components/StockPicker.tsx`, `components/PriceStatus.tsx`.
- Create flows: `xl:grid-cols-[minmax(0,1fr)_380px]`, form left, sticky (`xl:sticky xl:top-8`) preview right (circle: invite card as friends will see it; goal: target cost, autosave schedule, lock date); review step same split.
- Goal page: main value vs put in, progress, holdings, autosave controls; rail Add money + Withdraw/Locked.
- Add money: steps left, address + QR right. Account: sections incl. Appearance (`ThemeSwitch`). Stats: KPI tiles + payouts table. Stock: tokens + shell. Onboarding: split with SkyCard. 404/error: shell + tokens.
- Replace every remaining `bg-white` with `bg-card`.
- [ ] TESTING.md goals walkthrough + each page at 390/1440 both themes; `pnpm test && pnpm typecheck && pnpm check:writes`; commit per 2–3 pages.

### Task 7: Landing — 3D scene, stills, sections

**Files:** `pnpm --filter @kolo/web add three gsap` and `-D @types/three`. Create `web/src/components/landing/SkyScene.tsx`, `web/public/sky/{light,dark}.jpg`. Rewrite `web/src/components/landing/Landing.tsx` (split sections into `web/src/components/landing/sections/*.tsx`).
- `SkyScene({ mode: "light" | "dark" })`: port the module script from `sky-3d.html` (sky shader, Water with procedural normals + `uRefl` patch, skyline + windows, bridge + cable lights + aviation light, bloom/output/grain passes, GSAP `toLight/toDark`), sized to its container; `dynamic(() => import(...), { ssr: false })`; pause via IntersectionObserver + `visibilitychange`; quality tier: `navigator.connection?.saveData`, `deviceMemory < 4`, `hardwareConcurrency < 4`, reduced motion, or WebGL failure → render only the still; mobile: reflection 512, DPR ≤1.5; listens to `kolo:theme`.
- Stills: capture each mode at 1920×1080 from the running scene (headless screenshot), save as JPEG q≈82.
- Sections per `landing.html` and spec §5 (hero copy + frosted ticks pill, trust strip, ways-to-save grid with phone screens, stocks dark band with live `useStocks` prices, product frame on boundary, start-a-circle dashed card, trust cards 3+1, Built with (logos, no card), FAQ, final call + footer unchanged in content). Nav: glass → solid after hero, theme button uses `useTheme`. Start/existing-wallet handlers unchanged.
- [ ] Lighthouse mobile on `/` ≥85; reduced-motion shows still; both themes; commit `Web: landing with live Lagos sky`.

### Task 8: QA pass

- [ ] 390 / 1024 / 1440 × light / dark on every route; no horizontal scroll at 390; no theme flash on reload; focus rings visible; `pnpm test && pnpm typecheck && pnpm check:writes`; `next build` succeeds. Fix and commit `Web: revamp QA fixes`.
