// Turns a screencast.mjs frame folder into a 30 fps H.264 clip that keeps the real timing of each frame.
//   node frames-to-mp4.mjs <frame-dir> <out.mp4>
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [dir, out] = process.argv.slice(2);
const { wall, frames } = JSON.parse(fs.readFileSync(path.join(dir, "frames.json"), "utf8"));
const t0 = frames[0].t;
let list = "ffconcat version 1.0\n";
frames.forEach((fr, i) => {
  const next = i + 1 < frames.length ? frames[i + 1].t : t0 + wall;
  list += `file '${fr.f}'\nduration ${Math.max(0.034, next - fr.t).toFixed(4)}\n`;
});
list += `file '${frames[frames.length - 1].f}'\n`;
fs.writeFileSync(path.join(dir, "list.ffconcat"), list);
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.ffconcat"),
  "-vf", "fps=30,scale=1920:1080,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-an", out], { stdio: "inherit" });
console.log("wrote", out);
