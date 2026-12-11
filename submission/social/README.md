# Kolo launch visuals for X

Graphics and videos for the Base "Stocks Maxxing" launch posts. Everything is built from HTML in `src/` on the
app's own tokens (Geist, the `--k-*` colours, the Lagos lagoon stills) and rendered at the exact size. Gold only
marks money arriving. Every image that shows a stock as a holding carries the disclaimer. The public URL is
**usekolo.xyz**.

## Files

| File | Size | Length | Use |
|---|---|---|---|
| `avatar.png` | 400×400 | n/a | X profile picture |
| `banner.png` | 1500×500 | n/a | X header (left ~300px kept clear for the avatar) |
| `launch-card.png` | 1600×900 | n/a | Launch post: "Kolo is live on Base" |
| `proof-first-goal.png` | 1600×900 | n/a | Proof post: first goal on mainnet |
| `how-it-works-1.png` … `how-it-works-4.png` | 1080×1350 each | n/a | 4-image carousel post, in order |
| `naira-problem.png` | 1600×900 | n/a | Build-in-public story post (why users never need ETH) |
| `teaser-9x16.mp4` | 1080×1920, H.264, 30 fps, no audio | 14.6 s | Vertical teaser (pinned post, reposts) |
| `explainer-16x9.mp4` | 1920×1080, H.264, 30 fps, no audio | 29.6 s | Explainer post / reply under the launch post |
| `app-walkthrough-16x9.mp4` | 1920×1080, H.264, 30 fps, no audio | 43.1 s | Submission post: real app screens |

All videos have captions burned in and work muted.

## Alt text

**avatar.png**: Kolo logo: a white lowercase "k" with a gold sun-dot rising over a dark lagoon line, on an indigo-to-peach dawn sky.

**banner.png**: Dawn over the Lagos lagoon, with the cable-stayed bridge and skyline in silhouette. Text: "Your ajo, but the pot pays out in US stocks. Savings circles on Base. usekolo.xyz".

**launch-card.png**: Announcement over a dawn view of the Lagos lagoon: "Kolo is live on Base. Your ajo, but the pot pays out in US stocks." Ticks: Face ID sign-up, no seed phrase; Kolo never holds your money; Beta: up to $50 per circle or goal. A phone shows the circle screen for "Yaba Girls Ajo": $5 weekly, 4 members, pot split 50% NVDA and 50% AAPL, the turn order with "You" first, a Pay $5.00 button and who has paid this round. Footer: usekolo.xyz, Built on Base, and "Tokenized stocks issued by Coinbase. Not available in the US. Prices can go down as well as up."

**proof-first-goal.png**: Night view of the Lagos lagoon. Text: "First goal on mainnet: $1 → 0.008 NVDA. Tokenized NVDA, bought on Base for a Kolo goal." A receipt strip reads: Verified on Basescan; transaction 0x35b507fe…59ffa2f1e3; network Base mainnet; KoloVault 0xc2bf17e3…5eF715a814; price check within 1% of Coinbase's reference price. Footer: usekolo.xyz and the tokenized-stock disclaimer.

**how-it-works-1.png**: Step 1 of 4: "Friends save together, each week. Like any ajo: everyone puts the same amount of USDC into one pot, every week." Four friends (Ada, Tolu, Kemi and You) sit around a ring, each adding $5 to a $20 pot. Note: example circle.

**how-it-works-2.png**: Step 2 of 4: "On payout day, Kolo checks the price first. Kolo's agent compares the price on Aero with Coinbase's reference price. It buys only within 1%. Otherwise, it waits." A gauge shows the reference price with a ±1% band: inside the band, it buys on Aero; outside it, it waits and says why.

**how-it-works-3.png**: Step 3 of 4: "The shares go to whoever's turn it is. This week it's yours." A card marked "Your turn" says "Your pot arrived as stocks": half the pot in tokenized NVDA, half in tokenized AAPL. Below it, the turn order: You this week, then Ada, Tolu and Kemi. Includes the tokenized-stock disclaimer.

**how-it-works-4.png**: Step 4 of 4: "Kolo never holds your money. Your USDC and your stocks stay in your own account. It's live on Base." Facts: KoloCircles 0x5dcfE69f…0646a045c2; KoloVault 0xc2bf17e3…5eF715a814; 81 contract tests, including 6 on a Base mainnet fork; beta limits of $50 per circle or goal and $2,000 total. Footer: usekolo.xyz, Built on Base, and the disclaimer.

**naira-problem.png**: Quote: "I tried to buy $15 of ETH with naira to deploy Kolo. It took 3 apps." A row of steps runs from naira through three app tiles to "$15 of ETH". Beside it, on a sunrise panel: "So Kolo users never need ETH. Kolo covers the network fees. You save in USDC, and that's all you need." Ticks: No ETH to buy, Gas covered, USDC only.

**teaser-9x16.mp4**: Animated sunrise over a skyline. "Your ajo… but the pot pays out in US stocks." Four friends around a circle each add $5 to the pot: "Friends save together, every week." The sun rises, the pot turns gold and becomes NVIDIA and Apple tokens that land on "You", marked "Your turn": "On your turn, the pot arrives as US stocks." End card: kolo, Live on Base, usekolo.xyz. Tokenized-stock disclaimer shown.

**explainer-16x9.mp4**: Animated explainer in four steps, the same as the carousel: friends save together; on payout day Kolo checks Aero's price against Coinbase's reference price and buys only within 1%, otherwise it waits; the shares go to whoever's turn it is; Kolo never holds your money, with the contract addresses and test count. Ends on the proof, "First goal on mainnet: $1 → 0.008 NVDA, verified on Basescan", then kolo, Live on Base, usekolo.xyz. Tokenized-stock disclaimer shown.

**app-walkthrough-16x9.mp4**: Screen recording of the real Kolo app with captions. The landing page over the Lagos lagoon; Home with the balance, circles and goals; starting a goal for 0.1 shares of NVDA with $5 now and $5 weekly autosave, then the review screen; starting a circle named "Lekki Girls Ajo" while the invite preview updates. These local scenes are labelled "Shown on a Base mainnet fork". The last scene is the live app on Base mainnet: the first goal, 0.008 of 0.1 NVDA for $1.00 put in. Ends on kolo, Live on Base, usekolo.xyz. Tokenized-stock disclaimer shown.

## Notes

- The walkthrough's Home, goal and circle scenes come from the local demo stack (a Base mainnet fork), so they carry the
  "Shown on a Base mainnet fork" label. No payout is shown in the walkthrough. The last app scene is the real mainnet goal
  (kolo-lake.vercel.app/g/1, which shows the live reference-price value).
- The circle page (`/c/[id]`) could not be recorded: on the local dev server it returned a 500 error (a Next.js worker
  error) during this session, so the circle is shown through the "Start a circle" screen and the phone mock on
  `launch-card.png`.
- People's names (Ada, Tolu, Kemi) and the $5 example circle are illustrations, not users.

## Rebuilding

From `src/`:
- PNGs: `bash render.sh <name> <w> <h> [out] [?query]` (agent-browser, deviceScaleFactor 1).
- `teaser.html`, `explainer.html` and `walkthrough-end.html` expose a paused GSAP timeline. `node capture.mjs <cdp-ws-url> <page> <out-dir> 30`
  steps it frame by frame (get the URL with `agent-browser get cdp-url`), then
  `ffmpeg -framerate 30 -i <out-dir>/f%05d.jpg -c:v libx264 -pix_fmt yuv420p -movflags +faststart out.mp4`.
- Walkthrough: open the app in agent-browser with `--init-script walkthrough-overlay.js` (this hides the DevBar and draws the
  captions), sign in, then run `node screencast.mjs <cdp-ws-url> <home|goal|circle|mainnet> ../work/wt/<scene>` and
  `node frames-to-mp4.mjs` for each scene, then `bash assemble-walkthrough.sh`. The landing scene is a real screenshot of
  the hero, `../work/w-landing.png`.
