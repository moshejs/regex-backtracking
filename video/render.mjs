#!/usr/bin/env node
/* render.mjs: builds the videos.
     node video/render.mjs --out <dir>              both cuts, captions, poster frames
     node video/render.mjs --out <dir> --cut short  one cut
     node video/render.mjs --out <dir> --stills 4   a PNG every 4 seconds, no video
     node video/render.mjs --out <dir> --audit      layout check four times a second
     node video/render.mjs --text                   rewrite video/text/ only
     --audio take.wav   mix a recorded narration into the long cut (needs --cut)
   Needs Node 22+, ffmpeg with libx264 and any Chromium. No npm packages, no network. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { launch } from "./chrome.mjs";
import { CUTS, M, captionLines, fmt, narration, srt, youtube } from "./script.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const { values: o } = parseArgs({ options: { out: { type: "string" }, cut: { type: "string" }, stills: { type: "string" }, audit: { type: "boolean" }, text: { type: "boolean" }, audio: { type: "string" }, workers: { type: "string", default: "6" } } });

export const TEXT = {
  "long.srt": srt(CUTS.long), "short.srt": srt(CUTS.short),
  "narration-long.md": narration(CUTS.long), "narration-short.md": narration(CUTS.short),
  "youtube.md": youtube(),
};
for (const [f, s] of Object.entries(TEXT)) writeFileSync(join(here, "text", f), s);
if (o.text) process.exit(0);
if (!o.out) { console.error("--out <dir> is required (videos stay out of git)"); process.exit(2); }
if (o.audio && !o.cut) { console.error("--audio needs --cut long or --cut short"); process.exit(2); }
if (o.cut && !CUTS[o.cut]) { console.error("--cut is long or short"); process.exit(2); }
const out = resolve(o.out);
mkdirSync(out, { recursive: true });

const browser = await launch();
try {
  for (const cut of o.cut ? [CUTS[o.cut]] : Object.values(CUTS)) await build(cut);
} finally { await browser.close(); }

/* Drive the real page and photograph it. The step count it shows must equal the measured one. */
async function captureDemo() {
  const page = await browser.page(910, 900, 2);
  await page.goto(pathToFileURL(join(here, "../index.html")).href);
  const shots = {};
  for (const n of [8, 9, 10, 15, 18, 19]) {
    const shown = await page.evaluate(`(async () => {
      document.querySelector("#rx-presets").style.display = "none";
      document.querySelector("#rx-pattern").value = ${JSON.stringify(M.patterns.nested)};
      document.querySelector("#rx-string").value = ${JSON.stringify("a".repeat(n) + "!")};
      document.querySelector("#rx-run").click();
      await new Promise((r) => setTimeout(r, 6000));
      return document.querySelector("#rx-steps").textContent;
    })()`);
    const want = fmt(n === 19 ? M.cap : M.nested[n]);
    if (shown.replace(/[^\d,]/g, "") !== want) throw new Error(`the page shows ${shown} for ${n} a's, expected ${want}`);
    const clip = await page.evaluate(`(() => { const a = document.querySelector("#lab .toolbar").getBoundingClientRect(); return { x: a.left - 12, y: a.top + scrollY - 8, width: a.width + 24, height: ((a.width + 24) * 770) / 1720 }; })()`);
    shots[n] = "data:image/png;base64," + (await page.png(clip)).toString("base64");
  }
  return shots;
}

async function build(cut) {
  const shots = cut.name === "long" ? await captureDemo() : {};
  const lines = Object.fromEntries(cut.scenes.flatMap((s) => s.cues).map((q) => [q.text, captionLines(q.text)]));
  const open = async () => {
    const page = await browser.page(cut.width, cut.height);
    await page.goto(pathToFileURL(join(here, "stage.html")).href);
    await page.evaluate(`boot(${JSON.stringify({ ...cut, lines })}, ${JSON.stringify(shots)})`);
    return page;
  };

  if (o.audit || o.stills) {
    const page = await open();
    const every = o.audit ? 0.25 : +o.stills;
    const problems = new Map();
    for (let t = every / 2; t < cut.duration; t += every) {
      await page.evaluate(`seek(${t})`);
      if (o.audit) for (const p of await page.evaluate("audit()")) if (!problems.has(p)) problems.set(p, t);
      if (o.stills) writeFileSync(join(out, `${cut.name}-${t.toFixed(1).padStart(5, "0")}.png`), await page.png());
    }
    for (const [p, t] of problems) console.log(`${cut.name} ${t.toFixed(2)}s ${p}`);
    if (o.audit) console.log(`${cut.name}: ${problems.size} layout problems`);
    if (problems.size) process.exitCode = 1;
    return;
  }

  const total = Math.round(cut.duration * cut.fps), workers = Math.max(1, +o.workers), size = Math.ceil(total / workers);
  const tmp = mkdtempSync(join(out, ".parts-"));
  const parts = [];
  let done = 0;
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const from = w * size, to = Math.min(total, from + size), file = join(tmp, `${w}.mp4`);
    if (from >= to) return;
    parts[w] = file;
    const page = await open();
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "png", "-framerate", String(cut.fps), "-i", "-",
      "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-threads", "3", "-g", String(cut.fps * 2),
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", file], { stdio: ["pipe", "inherit", "inherit"] });
    const exit = once(ff, "exit");
    let png;
    for (let f = from; f < to; f++) {
      if (await page.evaluate(`seek(${f / cut.fps})`) || !png) png = await page.png();
      if (!ff.stdin.write(png)) await once(ff.stdin, "drain");
      if (++done % 600 === 0) console.log(`${cut.name}: ${done}/${total} frames`);
    }
    ff.stdin.end();
    if ((await exit)[0] !== 0) throw new Error("ffmpeg failed");
  }));
  writeFileSync(join(tmp, "list.txt"), parts.map((p) => `file '${p}'`).join("\n"));
  const video = join(out, `regex-backtracking-${cut.name}.mp4`);
  // Without a recording, a silent track keeps players and upload forms happy.
  const audio = o.audio ? ["-i", resolve(o.audio)] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"];
  await run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(tmp, "list.txt"), ...audio,
    "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", ...(o.audio ? ["-af", "apad"] : []), "-t", String(cut.duration), "-movflags", "+faststart", video]);
  rmSync(tmp, { recursive: true });
  writeFileSync(join(out, `regex-backtracking-${cut.name}.srt`), srt(cut));
  const page = await open();
  await page.evaluate(`seek(${cut.name === "long" ? cut.scenes[0].cues[2].end - 0.1 : cut.scenes[0].cues[1].end - 0.1})`);
  writeFileSync(join(out, `regex-backtracking-${cut.name}-poster.png`), await page.png());
  console.log(`${video} (${cut.duration.toFixed(1)}s)`);
}

async function run(cmd, args) {
  const [code] = await once(spawn(cmd, args, { stdio: "inherit" }), "exit");
  if (code) throw new Error(`${cmd} exited with ${code}`);
}
