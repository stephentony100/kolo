# Stocks Maxxing: FINAL submission form (copy & paste)

Deadline on this form: **Dec 12, 2026, 11:59pm EST** = **Dec 13, 04:59 UTC** = **5:59am Lagos (Sun)**.
Plan: post the X content today and tomorrow, get friends in, and **submit Sat Dec 12 evening (Lagos)**, after a final metrics refresh. The form takes one response, so submit once with the best real numbers.

---

**Email:** ooyedaretemiloluwa@gmail.com (as recorded)

**Full legal name:** use the name exactly as on your ID, since prizes need identity verification (you typed "Temiloluwa Oyedare").

**Telegram handle:** stephentonyyy
**Twitter handle:** stephentonyyy

**Project name:** Kolo

**One liner on your project**
Kolo is ajo on Base: friends save USDC together, and on each member's turn the pot is paid out as tokenized US stocks.

**Project socials:** https://x.com/koloonbase

**Your Project's Builder Code:** bc_rr5smzgt

**Entry type:** Build New

**Primary Base track:** Meme and Community Economies

**Final Partner you are submitting with:** None

**Deployment status:** Live on Base Mainnet

**Tokenized Stocks Integrated:** tick all of these:
NVDAc, AAPLc, METAc, GOOGLc, AMZNc, TSLAc, MSFTc, SPXCc (the form's spelling of SpaceX, our SPCXc), SNDKc, MSTRc
**Other:** ANTc, CRCLc, INTCc

**App / Protocol Contract Address(es) on Base**
KoloCircles 0x5dcfE69fBF5c8dFEA8f255625F9d4E0646a045c2, KoloVault 0xc2bf17e39a49c4718aCed885FAB0d75eF715a814

**Project Token Contract Address + Stock-Paired Pool / LP Address(es):** N/A

**Token Launch Date:** leave blank (no token)

**Project Details**
(i) User & problem: Young Nigerians and Africans who already save in ajo/esusu circles or PiggyVest but can't easily own US stocks. Brokers are hard to access, naira savings lose value, and crypto wallets feel foreign. Kolo meets them where they already save: with their people, in a circle, from a WhatsApp link.
(ii) What's unique: a community savings circle whose payout is stocks. Each round, members contribute USDC, and the pot is bought into a stock basket and sent to that round's member, the ajo way: deposits cover missed rounds, and a member who is behind has their own payout held until they catch up. Passkey sign-up, no seed phrase, no ETH needed, and Kolo never holds user funds. An agent runs rounds and autosaves on its own and explains waits ("US market closed, waiting for a fresh price").
(iii) Shipped:
- Nov 25: feasibility spike (contracts can hold and swap B20 stocks)
- Nov 26: contracts (KoloCircles + KoloVault), web app and agent, all on a mainnet fork
- independent security review with fixes
- Dec 6–9: full product redesign
- Dec 9–10: deployed to Base mainnet; agent live; first mainnet goal bought tokenized NVDA (tx 0x35b507fe1124147f8245cafef3cf5f38a500e20c38516e9a87777159ffa2f1e3)
- Dec 10: gas starter (users only hold USDC)
- Dec 11: usekolo.xyz, link previews
- 81 contract tests, including 6 on a Base mainnet fork with all 13 tokenized stocks

(iv) Tokenized stock integration:
- Kolo's contracts buy and hold Coinbase B20 tokenized stocks directly, then transfer them to recipients.
- Every buy is quoted on Aero's CL pools and must clear a floor from the Chainlink NAV feed (decimals normalized, multiplier-aware). It's executed only within 1% of the reference price, and stale or paused feeds (oracle-registry pause flag) make the round wait.
- Users see shares via the token multiplier (balanceOfUI), and goals track progress toward target shares.
- Transfers respect B20 policy checks; payouts to blocked addresses become claimable.

**List core metrics during the campaign period + analytics source link**
⚠️ Fill on Saturday with fresh real numbers. I'll pull them onchain for you right before you submit.
Template:
Campaign (mainnet live Dec 10 – Dec 12): [N] unique wallets · [N] total onchain transactions to Kolo contracts · $[X] USDC volume into tokenized stocks · [N] goals ([N] with autosave) · [N] circles, [N] members joined, [N] contributions · [N] DAU (Dec 12) · avg [X] transactions per user. Sources: https://usekolo.xyz/stats (computed from onchain events) · basescan.org/address/0x5dcfE69fBF5c8dFEA8f255625F9d4E0646a045c2 · basescan.org/address/0xc2bf17e39a49c4718aCed885FAB0d75eF715a814 · every transaction carries Builder Code bc_rr5smzgt.

**Live product URL:** https://usekolo.xyz

**Github Repo / technical docs link:** https://github.com/stephentony100/kolo

**Public X submission post URL tagging @buildonbase**
[link to the @koloonbase submission post, see X-PLAN.md → "Submission post" (with kolo-walkthrough-16x9.mp4)]

**Share your top 3 Build in Public progress Tweets**
[3 links, comma-separated]. Post these first (copy is in X-PLAN.md):
1. Your quote of the launch: "I've been building this for 2 weeks…" + proof-first-goal.png
2. Your naira story: "Tried to buy $15 of ETH with naira…" + naira-problem.png
3. @koloonbase build note: gas starter ("Build note: our gas sponsor wasn't approved in time…") or the how-it-works carousel

**If you win, what support do you need the most?**
1) Paymaster access and gas credits through CDP, so every user transaction is fully sponsored. 2) An introduction to a licensed naira on-ramp partner (NGN → USDC on Base); funding is our users' #1 hurdle. 3) A security audit before raising the $50/$2,000 beta caps. 4) Distribution and community reach in Nigeria and West Africa, where ajo already runs on trust.

**May we collect, store and use your contact details…:** Yes
**You have read the Official Rules:** Yes (after reading)
**You agree to the conditions:** tick it after reading. Kolo is not available to US users (onboarding eligibility step).
