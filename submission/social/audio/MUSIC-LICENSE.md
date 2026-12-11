# Music used in the Kolo launch videos

| | |
|---|---|
| File | `mixkit-lets-play-africa-1084.mp3` (1:54, MP3 256 kbps, 44.1 kHz stereo) |
| Title | Let's Play Africa |
| Artist | Michael Ramir C. |
| Source | Mixkit, track #1084. Listed on https://mixkit.co/free-stock-music/world/ (tags: Happy, Lively, Acoustic Guitar, Brass; no vocals tag). File: https://assets.mixkit.co/music/1084/1084.mp3 |
| License | Mixkit Stock Music Free License, https://mixkit.co/license/#musicFree |
| Downloaded | 2026-12-11 |

The license page says items under the Mixkit Stock Music Free License "can be used in your commercial and
non-commercial projects for free", and lists "Social Media video posts" and "Online marketing ads" as allowed. It does
not allow use in CDs/DVDs, video games, or TV/radio broadcasts, remixing the track into a music-only work, claiming it
as your own, or registering it with a rights-management service (Content ID). No attribution is required.

If X or YouTube ever flags the track, Mixkit asks that the claim details be forwarded to team@mixkit.co.

## Why not Pixabay

The brief asked for Pixabay Music first. Pixabay's music search sits behind a Cloudflare bot check that did not
clear for the automated browser, so the track came from Mixkit, the named fallback, under its own explicit free license.

## How it is used

`src/mix-audio.mjs` puts the track under Ezinne's voice (edge-tts `en-NG-EzinneNeural`): from the start of the track,
about -26.5 LUFS on its own, ducked further while she speaks (sidechain compression), 0.5 s fade-in, 1.5 s fade-out,
and +3 dB on the end card.
