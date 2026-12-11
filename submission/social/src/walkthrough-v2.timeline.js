// kolo-walkthrough-16x9.mp4: shared by walkthrough-v2.html (camera, captions, labels, taps) and mix-audio.mjs (sfx).
// Cut on the music's beats: 115 BPM, beat k at 0.505 + 0.52174 k s. Each caption stays up at least ~0.06 s per character.
// Camera rects are in still pixels (the stills are 4320 px wide); taps are rel to the scene start, at still pixels.
const TIMELINE = {
  "duration": 44.33,
  "scenes": [
    { "id": "sLanding", "start": 0, "end": 9.375, "in": "cut", "out": "whip",
      "cam": [ { "r": { "x": 0, "y": 135, "w": 4320 } },
               { "t": 0, "d": 3.9, "r": { "x": 250, "y": 420, "w": 3000 }, "ease": "power1.inOut" },
               { "t": 4.1, "d": 2.2, "r": { "x": 200, "y": 1180, "w": 2400 }, "ease": "power2.inOut" },
               { "t": 6.4, "d": 3.2, "r": { "x": 300, "y": 1350, "w": 2100 }, "ease": "sine.out" } ] },
    { "id": "sHome", "start": 9.375, "end": 14.592, "in": "whip", "out": "fade",
      "cam": [ { "r": { "x": 0, "y": 135, "w": 4320 } },
               { "t": 0.3, "d": 1.8, "r": { "x": 700, "y": 120, "w": 3000 }, "ease": "power2.inOut" },
               { "t": 2.2, "d": 3.0, "r": { "x": 860, "y": 200, "w": 2420 }, "ease": "sine.inOut" } ] },
    { "id": "sGoal", "start": 14.592, "end": 29.723, "in": "fade", "out": "whip",
      "cam": [ { "r": { "x": 0, "y": 0, "w": 4320 } },
               { "t": 0.3, "d": 1.4, "r": { "x": 840, "y": 800, "w": 2900 }, "ease": "power2.inOut" },
               { "t": 2.9, "d": 1.1, "r": { "x": 840, "y": 2550, "w": 2700 }, "ease": "power2.inOut" },
               { "t": 6.0, "d": 1.1, "r": { "x": 840, "y": 3640, "w": 2280 }, "ease": "power2.inOut" },
               { "t": 8.75, "d": 6.2, "r": { "x": 900, "y": 3890, "w": 2030 }, "ease": "sine.inOut" } ],
      "taps": [ { "t": 1.9, "x": 2826, "y": 1833 }, { "t": 4.1, "x": 1149, "y": 2967 }, { "t": 5.2, "x": 1938, "y": 3528 },
                { "t": 7.5, "x": 1692, "y": 4125 } ] },
    { "id": "sCircle", "start": 29.723, "end": 34.94, "in": "whip", "out": "fade",
      "cam": [ { "r": { "x": 700, "y": 80, "w": 3620 } },
               { "t": 0, "d": 2.0, "r": { "x": 760, "y": 100, "w": 3450 }, "ease": "sine.inOut" },
               { "t": 2.2, "d": 2.8, "r": { "x": 1420, "y": 250, "w": 2900 }, "ease": "power2.inOut" } ],
      "taps": [ { "t": 1.1, "x": 1782, "y": 1020 } ] },
    { "id": "sMainnet", "start": 34.94, "end": 40.679, "in": "fade", "out": "fade",
      "cam": [ { "r": { "x": 500, "y": 0, "w": 3820 } },
               { "t": 0.6, "d": 2.6, "r": { "x": 860, "y": 380, "w": 2340 }, "ease": "power2.inOut" },
               { "t": 3.3, "d": 2.4, "r": { "x": 900, "y": 420, "w": 2260 }, "ease": "sine.out" } ] },
    { "id": "sEnd", "start": 40.679, "end": 44.33, "in": "fade", "out": "fade" }
  ],
  "labels": [
    { "t": 0, "text": "" },
    { "t": 9.375, "text": "Shown on a Base mainnet fork" },
    { "t": 34.94, "text": "Live on Base mainnet", "live": true },
    { "t": 40.679, "text": "" }
  ],
  "disc": [0.3, 44.33],
  "captions": [
    { "in": 0.4, "out": 4.1, "text": "This is Kolo: your ajo, but the pot pays out in US stocks." },
    { "in": 4.3, "out": 9.05, "text": "Sign up with your fingerprint. No seed phrase, and you don't need to buy ETH." },
    { "in": 9.65, "out": 14.35, "text": "Home shows everything you have: your stocks, plus the USDC ready to save." },
    { "in": 14.9, "out": 17.5, "text": "Between payouts, save on your own." },
    { "in": 17.65, "out": 20.6, "text": "Pick a stock, set a target, and add money now." },
    { "in": 20.75, "out": 23.35, "text": "Then let autosave buy for you every week." },
    { "in": 23.5, "out": 29.45, "text": "Kolo only buys within 1% of Coinbase's reference price, and if the market's closed, it waits." },
    { "in": 30.07, "out": 34.67, "text": "Or start a circle. Your friends join from one WhatsApp link, in two taps." },
    { "in": 35.29, "out": 40.4, "text": "And it's real: on Base mainnet, our first goal turned $1 into tokenized NVIDIA." }
  ],
  // sound effects, at output times (taps are added from the scenes' taps by mix-audio.mjs)
  "sfx": [
    { "s": "whoosh", "at": 9.375 },
    { "s": "whoosh", "at": 14.7, "db": -4 },
    { "s": "whoosh", "at": 29.723 },
    { "s": "whoosh", "at": 35.05, "db": -4 },
    { "s": "sparkle", "at": 41.15 }
  ]
};
if (typeof module !== "undefined") module.exports = TIMELINE;
