// Frame-exact capture of an animated card. The page exposes window.seek(t) and window.DURATION (a paused GSAP
// timeline); this steps it at a fixed fps over the agent-browser session's CDP socket and saves one JPEG per frame.
//   node capture.mjs <ws-browser-url> <url-substring> <out-dir> [fps=30] [from=0] [to=DURATION]
// Then: ffmpeg -framerate 30 -i <out-dir>/f%05d.jpg -c:v libx264 -pix_fmt yuv420p -movflags +faststart out.mp4
import fs from "node:fs";
import path from "node:path";

const [wsUrl, match, outDir, fpsArg, fromArg, toArg] = process.argv.slice(2);
const fps = Number(fpsArg ?? 30);
fs.mkdirSync(outDir, { recursive: true });

const ws = new WebSocket(wsUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
};
const send = (method, params = {}, sessionId) =>
  new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, sessionId }));
  });
await new Promise((r) => (ws.onopen = r));

const { targetInfos } = await send("Target.getTargets");
const page = targetInfos.find((t) => t.type === "page" && t.url.includes(match));
if (!page) throw new Error("no page matching " + match);
const { sessionId } = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, sessionId)).result.value;

const dur = Number(toArg ?? (await evalJs("window.DURATION")));
const from = Number(fromArg ?? 0);
const n = Math.round((dur - from) * fps);
const t0 = Date.now();
for (let f = 0; f < n; f++) {
  const t = from + f / fps;
  await evalJs(`window.seek(${t}); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 93 }, sessionId);
  fs.writeFileSync(path.join(outDir, `f${String(f).padStart(5, "0")}.jpg`), Buffer.from(data, "base64"));
  if (f % 60 === 0) console.log(`frame ${f}/${n} t=${t.toFixed(2)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
console.log(`done: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
ws.close();
process.exit(0);
