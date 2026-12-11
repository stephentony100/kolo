// Mixes a video's soundtrack: Ezinne's voice lines placed at fixed times, brought to -16 LUFS (measured, then a fixed
// gain plus a peak limiter, so the level stays linear),
// over the Mixkit music bed, which sits low, ducks under the voice (sidechaincompress), fades in 0.5 s and out 1.5 s,
// and rises a little from `musicRise` (the end card). Writes 48 kHz stereo AAC at 192k.
//   node mix-audio.mjs <spec.json|timeline.js> <out.m4a>
// The spec has { duration, voice: [{ file, at }], musicRise?, musicOffset? }; voice files are in ../audio/voice.
// mix-video.sh muxes the result with the frames.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VOICE_DIR = path.join(HERE, "../audio/voice");
const MUSIC = path.join(HERE, "../audio/mixkit-lets-play-africa-1084.mp3");
const VOICE_LUFS = -16;
const MUSIC_LUFS = -27.5; // integrated loudness of the ducked music stem
const RISE_DB = 3;

const [specPath, out] = process.argv.slice(2);
const raw = fs.readFileSync(specPath, "utf8");
const spec = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
const D = spec.duration;
const n = spec.voice.length;

const voiceInputs = spec.voice.flatMap((v) => ["-i", path.join(VOICE_DIR, v.file)]);
const voiceBus =
  spec.voice.map((v, i) => `[${i}]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(v.at * 1000)}:all=1[v${i}];`).join("") +
  spec.voice.map((_, i) => `[v${i}]`).join("") +
  `amix=inputs=${n}:normalize=0:dropout_transition=0,apad=whole_dur=${D},atrim=0:${D}`;

const ff = (args) => spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...args], { encoding: "utf8", maxBuffer: 1 << 26 });
const lastJson = (s) => JSON.parse(s.slice(s.lastIndexOf("{"), s.lastIndexOf("}") + 1));

// pass 1: measure the voice bus
const m = lastJson(ff([...voiceInputs, "-filter_complex", `${voiceBus},loudnorm=I=${VOICE_LUFS}:TP=-2:LRA=11:print_format=json`, "-f", "null", "-"]).stderr);

// the music bed: start 10 dB under its own loudness, then calibrate so the ducked music stem lands at MUSIC_LUFS
const off = spec.musicOffset ?? 0;
const mm = lastJson(ff(["-ss", String(off), "-t", String(D), "-i", MUSIC, "-af", "loudnorm=print_format=json", "-f", "null", "-"]).stderr);
let bedGain = -27.5 + 3 - Number(mm.input_i);

const rise = spec.musicRise != null ? `,volume='pow(10,${RISE_DB}/20*clip((t-${spec.musicRise})/1.2,0,1))':eval=frame` : "";
const MIX = "[vo][duck]amix=inputs=2:normalize=0:dropout_transition=0,alimiter=limit=0.89:level=disabled[a]";
const graph = (gain, tail = MIX) =>
  `${voiceBus},volume=${(VOICE_LUFS - Number(m.input_i)).toFixed(2)}dB,alimiter=limit=0.8:attack=3:release=60:level=disabled,asplit=2[vo][vk];` +
  `[${n}]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${D},asetpts=N/SR/TB,volume=${gain.toFixed(2)}dB${rise},` +
  `afade=t=in:d=0.5,afade=t=out:st=${(D - 1.5).toFixed(2)}:d=1.5[mus];` +
  `[mus][vk]sidechaincompress=threshold=0.02:ratio=6:attack=25:release=450:knee=4[duck];` +
  tail;
const lufs = (gain, tail) => {
  const r = ff([...voiceInputs, "-ss", String(off), "-i", MUSIC, "-filter_complex", graph(gain, tail), "-map", "[l]", "-f", "null", "-"]).stderr;
  return Number((r.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop().match(/-?[\d.]+/)[0]);
};
const MUSIC_STEM = "[duck]ebur128[l];[vo]anullsink";
for (let i = 0; i < 2; i++) bedGain += MUSIC_LUFS - lufs(bedGain, MUSIC_STEM);

execFileSync(
  "ffmpeg",
  ["-v", "error", "-y", ...voiceInputs, "-ss", String(off), "-i", MUSIC, "-filter_complex", graph(bedGain), "-map", "[a]", "-t", String(D),
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", out],
  { stdio: "inherit" },
);
// report each stem's integrated loudness: the voice alone, the ducked music alone, and the mix
console.log(
  `voice ${lufs(bedGain, "[vo]ebur128[l];[duck]anullsink")} LUFS | music ${lufs(bedGain, MUSIC_STEM)} LUFS | mix ${lufs(bedGain, MIX + ";[a]ebur128[l]")} LUFS`,
);
console.log(`wrote ${out} (voice measured ${m.input_i} LUFS, gained to ${VOICE_LUFS}; music bed gain ${bedGain.toFixed(1)} dB)`);
