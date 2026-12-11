# Audio in the Kolo launch videos

All of the audio is from Mixkit and was downloaded on 2026-12-11. The files are **not in git**. The Mixkit licenses say
you can't redistribute an item on its own. Run `src/fetch-audio.sh` to download them into this folder (`*.mp3`
and `sfx/`, both gitignored). There is no voice-over: the burned-in captions tell the story.

## Music

| | |
|---|---|
| File | `mixkit-lets-play-africa-1084.mp3` (1:54, MP3 256 kbps, 44.1 kHz stereo, about 115 BPM) |
| Title | Let's Play Africa |
| Artist | Michael Ramir C. |
| Source | Mixkit track #1084, listed on https://mixkit.co/free-stock-music/world/. File: https://assets.mixkit.co/music/1084/1084.mp3 |
| License | Mixkit Stock Music Free License, https://mixkit.co/license/#musicFree |

The license says the track "can be used in your commercial and non-commercial projects for free". It lists "Social
Media video posts" and "Online marketing ads" as allowed uses, and no attribution is required. It does not allow use on CDs
or DVDs, in video games, or in TV/radio broadcasts. It also forbids remixing the track into a music-only work, claiming it as your own, or
registering it with a rights-management service such as Content ID. If a platform flags it, Mixkit asks for the claim
details at team@mixkit.co.

Pixabay Music was the first choice, but its search sits behind a Cloudflare bot check that the automated browser could not
pass, so the track came from Mixkit instead.

## Sound effects

License for all of them: the **Mixkit Sound Effects Free License**, https://mixkit.co/license/#sfxFree. It covers
commercial and non-commercial use, including social media video posts and online ads, with no attribution required.
You may not redistribute an item on its own (as stock, or in a tool or template), claim it as your own, or register it
with a rights-management service.

| File | Mixkit title (#id) | Listed on | Download URL | Used for |
|---|---|---|---|---|
| `sfx/1489.wav` | Air woosh (1489) | https://mixkit.co/free-sound-effects/whoosh/ | https://assets.mixkit.co/active_storage/sfx/1489/1489.wav | Scene transitions and whip-pans (quieter on cross-fades) |
| `sfx/1109.wav` | Select click (1109) | https://mixkit.co/free-sound-effects/click/ | https://assets.mixkit.co/active_storage/sfx/1109/1109.wav | Taps on chips and buttons in the app shots; the explainer's "buys" highlight |
| `sfx/2003.wav` | Coins sound (2003) | https://mixkit.co/free-sound-effects/coin/ | https://assets.mixkit.co/active_storage/sfx/2003/2003.wav | Each member's $5 landing in the pot, pitched up a little each time |
| `sfx/3109.wav` | Relaxing bell chime (3109) | https://mixkit.co/free-sound-effects/bell/ | https://assets.mixkit.co/active_storage/sfx/3109/3109.wav | "Your turn" |
| `sfx/867.wav` | Fairy glitter (867) | https://mixkit.co/free-sound-effects/magic/ | https://assets.mixkit.co/active_storage/sfx/867/867.wav | The pot turning into stocks; the $1 → 0.008 NVDA proof |
| `sfx/2633.wav` | Sweeping sparkle presentation intro (2633) | https://mixkit.co/free-sound-effects/magic/ | https://assets.mixkit.co/active_storage/sfx/2633/2633.wav | The rise into the end-card logo |

## How it is mixed

`src/mix-audio.mjs` uses the music as the main bed from the start of the track. It sets the music level so the whole
mix lands at -16 LUFS integrated, with a 0.3 s fade-in and a 2 s fade-out over the end card. Each effect is peak-matched
to sit 8–10 dB under the music's peak, or 12–14 dB under on cross-fade whooshes. The timings are in `src/teaser-cut.json`,
`src/explainer-cut.json` and `src/walkthrough-v2.timeline.js`.
