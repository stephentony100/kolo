// Records a scene of the real app over the agent-browser session's CDP socket by polling screenshots, writing
// JPEG frames + timestamps (no realtime encoding, which stalled agent-browser's own recorder on this machine), while
// running the scene's steps. Steps live in walkthrough-scenes.mjs.
//   node screencast.mjs <ws-browser-url> <scene-name> <out-dir>
// Assemble a scene with: node frames-to-mp4.mjs <out-dir> <out.mp4>
import fs from "node:fs";
import path from "node:path";
import { SCENES } from "./walkthrough-scenes.mjs";

const [wsUrl, sceneName, outDir] = process.argv.slice(2);
const scene = SCENES[sceneName];
if (!scene) throw new Error("unknown scene " + sceneName);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const ws = new WebSocket(wsUrl);
let id = 0;
const pending = new Map();
const frames = [];
let sessionId;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  } else if (m.method === "Page.screencastFrame") {
    const f = `f${String(frames.length).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(outDir, f), Buffer.from(m.params.data, "base64"));
    frames.push({ f, t: m.params.metadata.timestamp });
    send("Page.screencastFrameAck", { sessionId: m.params.sessionId }, sessionId).catch((err) => console.error("ack", err.message));
  }
};
const send = (method, params = {}, sid) =>
  new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, sessionId: sid }));
  });
await new Promise((r) => (ws.onopen = r));

const { targetInfos } = await send("Target.getTargets");
const page = targetInfos.find((t) => t.type === "page" && !t.url.startsWith("about:") && !t.url.startsWith("chrome"));
if (!page) throw new Error("no page");
({ sessionId } = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, sessionId)).result.value;
const waitFor = async (expr, ms = 60000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await js(expr).catch(() => false)) return true;
    await sleep(250);
  }
  throw new Error("timed out waiting for " + expr);
};
const typeText = (text) => send("Input.insertText", { text }, sessionId);
const ctx = { js, sleep, waitFor, typeText, goto: (url) => send("Page.navigate", { url }, sessionId) };

if (scene.before) await scene.before(ctx);
let recording = true;
const grab = (async () => {
  // Poll screenshots as fast as the page renders them (Page.startScreencast only delivered a frame or two headless).
  while (recording) {
    const t = Date.now();
    const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 90 }, sessionId);
    const f = `f${String(frames.length).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(outDir, f), Buffer.from(data, "base64"));
    frames.push({ f, t: t / 1000 });
  }
})();
const start = Date.now();
await scene.run(ctx);
recording = false;
await grab;
const wall = (Date.now() - start) / 1000;
fs.writeFileSync(path.join(outDir, "frames.json"), JSON.stringify({ wall, frames }, null, 0));
console.log(`${sceneName}: ${frames.length} frames over ${wall.toFixed(1)}s`);
ws.close();
process.exit(0);
