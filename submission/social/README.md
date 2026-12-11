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

### Videos with music and sound (use these for the posts)

The three `kolo-*.mp4` files replace the silent videos above for posting. Each one has a light Afro music bed and a few
subtle sound effects, all from Mixkit (see `audio/AUDIO-LICENSES.md`). There is no voice-over: the burned-in captions
carry the story, and each caption stays up for at least ~0.06 s per character. Scene changes land on the music's beats
(115 BPM). All three are H.264 yuv420p at 30 fps with `+faststart`, with AAC 48 kHz stereo at 192k, mixed to -16 LUFS
integrated with a true peak of about -1.3 dBFS.

| File | Size | Length | Use |
|---|---|---|---|
| `kolo-teaser-9x16.mp4` | 1080×1920, 3.1 MB | 15.2 s | Pinned post and reposts (vertical teaser) |
| `kolo-walkthrough-16x9.mp4` | 1920×1080, 21.6 MB | 44.3 s | Submission post: the real app, with smooth camera moves |
| `kolo-explainer-16x9.mp4` | 1920×1080, 6.8 MB | 34.9 s | Explainer post / reply under the launch post |

The MP4s are gitignored. They are in `C:\Users\NT\Desktop\Kolo social\` and can be rebuilt from `src/` (see Rebuilding).

Sound effects: a soft whoosh on scene changes and whip-pans, a light click under each tap ripple in the app shots, a coin
as each member's $5 lands in the pot (pitched up a step each time), a warm bell chime on "Your turn", a glitter as the pot
becomes stocks (and on the $1 → 0.008 NVDA proof), and a sparkle rise into the end-card logo.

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

**kolo-teaser-9x16.mp4**: Animated sunrise over a skyline, set to light Afro music. "Your ajo… but the pot pays out in US stocks." Four friends (Ada, Tolu, Kemi and You) each add $5 to the pot, with a soft coin sound for each one: "Friends save together, every week." The sun rises, a "Your turn" tag appears under You with a chime, and the pot turns gold and becomes NVIDIA and Apple tokens that land on You: "On your turn, the pot arrives as US stocks." End card: kolo, Live on Base, usekolo.xyz. Tokenized-stock disclaimer shown.

**kolo-walkthrough-16x9.mp4**: A captioned tour of the real Kolo app, set to light Afro music, with slow camera pans and push-ins. Soft rings mark each tap. The usekolo.xyz landing page ("Save with your people. Get paid in US stocks.") pans down to the Face ID sign-up and No seed phrase ticks. Home, labelled "Shown on a Base mainnet fork", pushes into the balance card: $490.00, with $0.00 in stocks and $490.00 USDC ready to save. Start a goal: NVIDIA picked, a 0.1-share target and $5 to add now, then autosave at $5 weekly, ending on the note that Kolo waits if the market's closed. Start a circle: "Lekki Girls Ajo" at $5 weekly, pushing into the invite preview friends will see. Then the live app on Base mainnet, labelled "Live on Base mainnet": the first goal, 0.008 of 0.1 NVDA for $1.00 put in. Ends on kolo, Live on Base, Save with your people, usekolo.xyz. Tokenized-stock disclaimer shown throughout.

**kolo-explainer-16x9.mp4**: The animated explainer set to light Afro music, in the same four steps as the carousel. Friends save together each week. On payout day Kolo compares Aero's price with Coinbase's reference price, waits while it's more than 1% off and buys once it's within 1%. The shares go to whoever's turn it is. Kolo never holds your money, shown with the contract addresses and test count. Then "First goal on mainnet: $1 → 0.008 NVDA, verified on Basescan", and the end card: kolo, Live on Base, usekolo.xyz. Tokenized-stock disclaimer shown.

## Notes

- The walkthrough (`kolo-walkthrough-16x9.mp4`) is built from crisp stills, not a screen recording. The Home, goal and circle stills come from
  the local demo stack (a Base mainnet fork, seeded with `agent/scripts/dev-seed.ts`). The fork's prices were too old
  for an instant buy, so its goal form reads "Adding now: Nothing yet" and Home shows $0.00 in stocks. Because of that,
  the camera stays on the Add now and Autosave controls. The landing page and the goal page are the live usekolo.xyz.
- Music: Mixkit's free license allows social video posts but not registering the track with Content ID. If a platform
  flags it, see `audio/AUDIO-LICENSES.md`.

- The walkthrough's Home, goal and circle scenes come from the local demo stack (a Base mainnet fork), so they carry the
  "Shown on a Base mainnet fork" label. No payout is shown in the walkthrough. The last app scene is the real mainnet goal
  (usekolo.xyz/g/1, which shows the live reference-price value).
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

Music-and-sound videos (`kolo-*.mp4`):
- Audio: `bash fetch-audio.sh` downloads the Mixkit music and sound effects into `../audio` (not in git).
- Teaser and explainer: the same `capture.mjs`, re-timed to the music with the `REMAP` env (the `remap` list in
  `teaser-cut.json` / `explainer-cut.json`). For example:
  `REMAP="$(node -e 'console.log(JSON.stringify(require("./teaser-cut.json").remap))')" node capture.mjs <cdp-ws-url> teaser.html ../work/teaser-v 30`.
- Walkthrough: stills at a 1440-px viewport with deviceScaleFactor 3 (`agent-browser set viewport 1440 900 3`; the goal
  form at 1440×1680). Run `stills-hide.js` in the page first to hide the DevBar, and save the stills to `../work/stills/`
  (landing, home, goal, circle, mainnet). `walkthrough-v2.html` moves an eased camera over them and draws the tap ripples,
  on the timings in `walkthrough-v2.timeline.js`. Capture it with
  `node capture.mjs <cdp-ws-url> walkthrough-v2.html ../work/walk-v 30`.
- Then run `bash build-video.sh <frames-dir> <spec> ../kolo-<name>.mp4`. It encodes the frames, then runs `mix-audio.mjs`,
  which sets the music so the mix lands at -16 LUFS (0.3 s fade-in, 2 s fade-out on the end card) and places each effect
  peak-matched 8–10 dB under the music's peak. Finally it muxes the two. Set `STEM=sfx` to render the effects alone for a
  level check.
