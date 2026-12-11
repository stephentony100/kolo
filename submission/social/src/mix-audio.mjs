// Mixes a video's soundtrack: the Mixkit music bed as the main sound, about -16 LUFS integrated, with a short fade-in
// and a fade-out over the end card, plus a few Mixkit sound effects timed to the on-screen action. Every effect is
// peak-matched to sit REL dB under the music's peak (6–10 dB), so they read as accents, not as a second layer.
// Writes 48 kHz stereo AAC at 192k.
//   node mix-audio.mjs <spec.json|timeline.js> <out.m4a>
// spec: { duration, remap?, sfx: [{ s, at, src?, db?, semis? }] }. `s` names an effect in LIB, `at` is the output time
// (or the animation's own time with src: true, mapped through `remap`), `db` trims the level, `semis` shifts the
// pitch (the four coins climb). Walkthrough scenes' `taps` add a click each. The audio files are not in git (their
// licenses forbid redistributing them on their own); fetch-audio.sh downloads them into ../audio.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AUDIO = path.join(HERE, "../audio");
const MUSIC = path.join(AUDIO, "mixkit-lets-play-africa-1084.mp3");
const TARGET_LUFS = -16;
const FADE_IN = 0.3, FADE_OUT = 2.0;

// align = the moment in the file that lands on the event (a whoosh's peak, a click's onset); rel = dB under the music peak
const LIB = {
  whoosh: { file: "sfx/1489.wav", align: 0.72, rel: -10 }, // Air woosh
  tap: { file: "sfx/1109.wav", align: 0.0, rel: -10 }, // Select click
  coin: { file: "sfx/2003.wav", align: 0.03, rel: -9 }, // Coins sound
  chime: { file: "sfx/3109.wav", align: 0.035, rel: -8 }, // Relaxing bell chime
  glitter: { file: "sfx/867.wav", align: 0.1, rel: -9, dur: 1.5 }, // Fairy glitter
  sparkle: { file: "sfx/2633.wav", align: 0.93, rel: -9 }, // Sweeping sparkle presentation intro
};

const [specPath, out] = process.argv.slice(2);
const raw = fs.readFileSync(specPath, "utf8");
const spec = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1).replace(/^\s*\/\/.*$/gm, ""));
const D = spec.duration;

// source (animation) time -> output time, through the piecewise-linear remap
const outOf = (s) => {
  const r = spec.remap;
  if (!r) return s;
  for (let i = 1; i < r.length; i++) {
    const [o0, s0] = r[i - 1], [o1, s1] = r[i];
    if (s <= s1) return o0 + ((s - s0) / (s1 - s0)) * (o1 - o0);
  }
  return r[r.length - 1][0];
};
const events = (spec.sfx || []).map((e) => ({ ...e, t: e.src ? outOf(e.at) : e.at }));
for (const sc of spec.scenes || []) for (const tp of sc.taps || []) events.push({ s: "tap", t: sc.start + tp.t });
events.sort((a, b) => a.t - b.t);

const ff = (args) => spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...args], { encoding: "utf8", maxBuffer: 1 << 26 });
const lufsOf = (stderr) => Number(stderr.match(/I:\s+(-?[\d.]+) LUFS/g).pop().match(/-?[\d.]+/)[0]);
const peakOf = (file, extra = []) => {
  const r = ff([...extra, "-i", file, "-af", "astats=metadata=0", "-f", "null", "-"]).stderr;
  return Number(r.match(/Peak level dB:\s*(-?[\d.]+)/g).pop().match(/-?[\d.]+$/)[0]);
};

// the music, faded, at unity: its loudness and peak decide the gains
const musicChain = `aresample=48000,aformat=channel_layouts=stereo,atrim=0:${D},asetpts=N/SR/TB,afade=t=in:d=${FADE_IN},afade=t=out:st=${(D - FADE_OUT).toFixed(3)}:d=${FADE_OUT}`;
const mI = lufsOf(ff(["-i", MUSIC, "-af", `${musicChain},ebur128`, "-f", "null", "-"]).stderr);
const mPeak = peakOf(MUSIC, ["-t", String(D)]);
const peaks = Object.fromEntries(Object.entries(LIB).map(([k, v]) => [k, peakOf(path.join(AUDIO, v.file))]));

const build = (musicGain) => {
  const inputs = ["-i", MUSIC];
  const mute = process.env.STEM === "sfx" ? -120 : 0; // STEM=sfx renders the effects alone (level checks)
  let g = `[0]${musicChain},volume=${(musicGain + mute).toFixed(2)}dB[m];`;
  const labels = ["[m]"];
  events.forEach((e, i) => {
    const L = LIB[e.s];
    inputs.push("-i", path.join(AUDIO, L.file));
    const gain = mPeak + musicGain + L.rel + (e.db || 0) - peaks[e.s];
    const start = e.t - L.align; // may be < 0 only for an effect at the very start
    const pitch = e.semis ? `asetrate=${Math.round(44100 * 2 ** (e.semis / 12))},` : "";
    g +=
      `[${i + 1}]${pitch}aresample=48000,aformat=channel_layouts=stereo,` +
      (start < 0 ? `atrim=start=${(-start).toFixed(3)},asetpts=N/SR/TB,` : "") +
      (L.dur ? `atrim=0:${L.dur},afade=t=out:st=${L.dur - 0.4}:d=0.4,` : "") +
      `volume=${gain.toFixed(2)}dB,adelay=${Math.round(Math.max(0, start) * 1000)}:all=1[e${i}];`;
    labels.push(`[e${i}]`);
  });
  g += `${labels.join("")}amix=inputs=${labels.length}:normalize=0:dropout_transition=0,atrim=0:${D},alimiter=limit=0.84:level=disabled[a]`;
  return { inputs, g };
};

// set the music so the whole mix lands on TARGET_LUFS (two measuring passes)
let musicGain = TARGET_LUFS - mI;
for (let i = 0; i < (process.env.STEM ? 0 : 2); i++) {
  const { inputs, g } = build(musicGain);
  const I = lufsOf(ff([...inputs, "-filter_complex", g + ";[a]ebur128[l]", "-map", "[l]", "-f", "null", "-"]).stderr);
  musicGain += TARGET_LUFS - I;
}
const { inputs, g } = build(musicGain);
execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", g, "-map", "[a]", "-t", String(D),
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", out], { stdio: "inherit" });
const musicOnly = lufsOf(ff(["-i", MUSIC, "-af", `${musicChain},volume=${musicGain.toFixed(2)}dB,ebur128`, "-f", "null", "-"]).stderr);
console.log(`wrote ${out}: music ${musicOnly} LUFS on its own (gain ${musicGain.toFixed(1)} dB), ${events.length} effects:`);
console.log(events.map((e) => `${e.s}@${e.t.toFixed(2)}`).join(" "));
