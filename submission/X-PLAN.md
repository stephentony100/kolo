# Kolo on X: launch plan (Thu Dec 10 to Sat Dec 12, 2026)

Two accounts:
- **@Kolo** (new brand account, handle TBD): posts the launch, the explainers and the submission.
- **You** (personal): the founder story. You quote-post or reply to Kolo's posts. This is where reach comes from at first.

Voice: warm, a little Naija, plain English. No "returns / interest / earn / profit", no "own Apple", no implied endorsement. Only real numbers.

**Tags.**
- `@buildonbase` goes on the submission post. It's required.
- Credit `@aeroxyz` (Aero) and `@chainlink` only where we describe using them, in replies, not the main post.
- Don't tag Coinbase or Base staff in posts asking for attention. Reply to them genuinely when they post about tokenized stocks or onchain savings.

**Links.** X shows posts with links to fewer people. Put the main link **in the first reply** and say "link below 👇" in the post. The submission post is the exception: it carries the video, and the link goes in the first reply.

**Media.** All visuals are in `submission/social/` (see its README for files and alt text). Always add alt text.

---

## 0. Set up the Kolo account (tonight, 10 min)
- **Name:** Kolo
- **Bio (≤160):** `Your ajo, but the pot pays out in US stocks. Save USDC with friends on Base. Your turn, your shares. Beta · not available in the US.`
- **Location:** Lagos · onchain
- **Website:** https://kolo-lake.vercel.app
- **Avatar / header:** `submission/social/avatar.png`, `submission/social/banner.png`
- Follow @buildonbase, @base, @coinbase, @aeroxyz, @chainlink, and the Stocks Maxxing builders listed on base.org/stocksmaxxing.

---

## Thu Dec 10, tonight: "it's live"

**Kolo, launch post (pin it).** Attach `launch-card.png` or `teaser-9x16.mp4`.
> Ajo, but the pot pays out in US stocks.
>
> Save USDC with your people every week. When it's your turn, the pot lands in your wallet as tokenized NVDA, AAPL and more, on Base.
>
> Face ID sign-up. No seed phrase. Kolo never holds your money.
>
> Live now (beta) 👇

↳ **Reply 1:** `https://kolo-lake.vercel.app`, beta limits: $50 per circle or goal. Tokenized stocks issued by Coinbase. Not available in the US. Prices can go down as well as up.

**You, quoting the launch post.** Attach `proof-first-goal.png`.
> I've been building this for 2 weeks: ajo savings circles that pay out in stocks.
>
> Tonight it's live on @base mainnet. First real goal: $1 → 0.008 tokenized $NVDA, from a passkey wallet, no seed phrase.
>
> Contracts cost $0.09 to deploy. Proof below 👇

↳ **Reply:** `basescan.org/tx/0x35b507fe1124147f8245cafef3cf5f38a500e20c38516e9a87777159ffa2f1e3`

---

## Fri Dec 11: show how it works + get people in

**Morning, you: the naira story.** Attach `naira-problem.png`. This is your most relatable post.
> Tried to buy $15 of ETH with naira yesterday to deploy my app.
>
> Transak: no NGN. Exchange P2P → convert → withdraw on the right network → forward to another wallet. 3 apps, 1 hour.
>
> So I made sure Kolo users never need ETH. You hold USDC, Kolo covers the network fee.

**Midday, Kolo: how it works.** Attach `how-it-works-1..4.png` (4 images) or `explainer-16x9.mp4`.
> How a Kolo circle works:
>
> 1. Friends put in USDC every week
> 2. On payout day, Kolo's agent checks Coinbase's reference price and buys only within 1% of it
> 3. The shares go to whoever's turn it is
> 4. Miss a week? Your deposit covers it, the ajo way
>
> All onchain.

↳ **Reply (credits):** Prices come from @chainlink feeds for Coinbase's tokenized stocks; swaps go through @aeroxyz on Base. If the market's closed or the price is stale, the circle waits instead of overpaying.

**Afternoon, you: the call for users (the traction post).**
> Do you run an ajo or esusu with friends or colleagues?
>
> I'll set up your circle on Kolo this weekend: pick $2–$10 a week and a stock or two, and everyone joins from one WhatsApp link.
>
> First 10 circles get help with everything. Reply or DM 🙏🏾

**Evening, Kolo: build in public (paymaster → gas starter).**
> Build note: our gas sponsor wasn't approved in time, so we shipped a fallback in an afternoon.
>
> New Kolo users with USDC get a few cents of network fee money from Kolo's agent: capped per wallet, per day, and it never touches payout funds.
>
> Nobody should need to buy ETH to save.

**Evening, you: optional quote** of the Kolo build note, with one line: "Hardest part of shipping onchain in Nigeria isn't the code, it's the on-ramp."

---

## Sat Dec 12: numbers + submission (submit by 18:00 UTC, 7pm Lagos, to be safe)

**Morning, Kolo: real stats.** Fill them in from https://kolo-lake.vercel.app/stats. Real numbers only.
> Kolo, 2 days on Base mainnet:
>
> [N] people saving
> [N] circles started
> $[X] saved into tokenized stocks
> [N] goals with autosave on
>
> Every number is computed from onchain events. Public page below 👇

**Submission post (Kolo, with `app-walkthrough-16x9.mp4`):** tag @buildonbase here.
> Kolo: your ajo, but the pot pays out in US stocks.
>
> Save USDC with your people; on your turn the pot arrives as tokenized NVDA, AAPL and more, on @buildonbase.
>
> Passkey sign-up, no ETH needed, and Kolo never holds your money.
>
> Built for Stocks Maxxing 👇

↳ **Reply 1:** Try it: https://kolo-lake.vercel.app (beta: $50 per circle or goal).
↳ **Reply 2:** How it works: each round's pot is bought only within 1% of Coinbase's reference price (@chainlink feeds), swapped on @aeroxyz, and sent straight to that round's member. Market closed? It waits and tells you why.
↳ **Reply 3:** Missed payments work the way ajo already does: a deposit covers a miss, and if you're behind, your own payout is held until you catch up.
↳ **Reply 4:** Between payouts: goals. "Aim for 0.1 NVDA", autosave $5 weekly, or lock it till a date.
↳ **Reply 5:** Open source: github.com/stephentony100/kolo · Contracts on Basescan: KoloCircles 0x5dcf…45c2, KoloVault 0xc2bf…a814. Tokenized stocks issued by Coinbase. Not available in the US. No voting rights. Prices can go down as well as up.

**You:** quote the submission post with one personal line, e.g. "Two weeks, one clay money box (that's what kolo means), and a lot of naira-to-ETH pain. Here's Kolo 👇"

**Then submit the Google Form** with the submission post's link. The entry doesn't count until the form is in.

---

## Daily engagement (20–30 min a day, this is where traction comes from)
- Reply thoughtfully to **5–10 posts** from other Stocks Maxxing builders (the list on base.org/stocksmaxxing). Add something real ("how are you handling the stale price on weekends?"), never "great project, check mine".
- Reply to Nigerian crypto and fintech voices when they talk about ajo, savings, PiggyVest or dollar savings. Show how Kolo does it; don't spam the link.
- Answer every reply and DM on your posts within the hour. Early replies boost reach.
- Repost (with a comment) anyone who tries Kolo, but only with their permission.

## WhatsApp invite (for friends, to get real users)
> Hey! I built an app for ajo where the pot pays out in US stocks (like Nvidia) instead of naira. It's live and I'd love you in my first circle: $2/week, 4 of us.
> 1) Open: https://kolo-lake.vercel.app
> 2) Sign up with Face ID / fingerprint (no app download, no seed phrase)
> 3) I'll help you get $3 of USDC in (Bybit P2P), or send you some to start
> Reply "in" and I'll send the circle link 🙏🏾

Real-user checklist: 3–5 friends signed up, a $1–2 goal each, one circle with 3–4 members joined and round 1 paid. That's genuine onchain traction for the judges.
