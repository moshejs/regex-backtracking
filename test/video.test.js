/* The video's numbers, captions and committed text files, checked against engine.js. */
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const Engine = require("../engine.js");

const script = import("../video/script.mjs");
const measure = import("../video/measure.mjs");
const steps = (p, s) => Engine.makeMatcher().run(Engine.parse(p), s).steps;

test("video: headline counts are what the engine takes", async () => {
  const { M } = await script;
  const s = "a".repeat(18) + "!";
  assert.equal(M.nested[18], steps("(a+)+$", s));
  assert.equal(M.plain18, steps("a+$", s));
  assert.equal(M.anchored18, steps("^a+$", s));
  assert.equal(M.starts4.reduce((a, b) => a + b), steps("(a+)+$", "aaaa!"));
});

test("video: the engine tries as many splits as the picture shows", async () => {
  const { splits, countSplits } = await measure;
  for (const n of [4, 5, 8]) { assert.equal(splits(n).length, 2 ** (n - 1)); assert.equal(countSplits(n), 2 ** (n - 1)); }
});

test("video: a+$ accepts the same strings as (a+)+$", () => {
  const run = (p, s) => Engine.makeMatcher().run(Engine.parse(p), s).matched;
  for (let len = 0; len <= 6; len++) for (let bits = 0; bits < 2 ** len; bits++) {
    const s = Array.from({ length: len }, (_, i) => ((bits >> i) & 1 ? "a" : "b")).join("");
    assert.equal(run("a+$", s), run("(a+)+$", s), JSON.stringify(s));
  }
});

test("video: lengths, caption size and reading speed", async () => {
  const { CUTS, captionLines, plain } = await script;
  assert.ok(CUTS.long.duration >= 180 && CUTS.long.duration <= 300, `long is ${CUTS.long.duration}s`);
  assert.ok(CUTS.short.duration < 60, `short is ${CUTS.short.duration}s`);
  for (const c of Object.values(CUTS)) for (const q of c.scenes.flatMap((s) => s.cues)) {
    assert.ok(captionLines(q.text).every((l) => l.length <= 42), q.text);
    assert.ok(plain(q.text).length / (q.end - q.start) <= 17.5, `too fast: ${q.text}`);
  }
});

test("video: committed text files match the script", async () => {
  const { CUTS, srt, narration, youtube } = await script;
  const want = { "long.srt": srt(CUTS.long), "short.srt": srt(CUTS.short), "narration-long.md": narration(CUTS.long), "narration-short.md": narration(CUTS.short), "youtube.md": youtube() };
  for (const [f, s] of Object.entries(want)) assert.equal(fs.readFileSync(path.join(__dirname, "../video/text", f), "utf8"), s, `${f} is stale: run node video/render.mjs --text`);
});
