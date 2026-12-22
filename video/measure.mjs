/* measure.mjs: every step count the video shows, measured by running engine.js.
   Nothing here is typed in by hand. Outside figures (Cloudflare's) live in script.mjs
   next to their source. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const Engine = require("../engine.js");
const Challenges = require("../challenges.js");

export const NESTED = "(a+)+$";
export const PLAIN = "a+$";
export const ANCHORED = "^a+$";
export const EQUALS = ".*.*=.*"; // Cloudflare's own simplification
const words = Challenges.CHALLENGES.find((c) => c.id === "words");
export const WORDS = words.original;
export const WORDS_FIX = words.solution;

export const attack = (n) => "a".repeat(n) + "!";

export function run(pattern, input, stepCap = Engine.STEP_CAP) {
  return Engine.makeMatcher({ stepCap }).run(Engine.parse(pattern), input);
}
function steps(pattern, input, want) {
  const r = run(pattern, input);
  if (r.capped) throw new Error(`${pattern} hit the step cap on ${JSON.stringify(input)}`);
  if (r.matched !== want) throw new Error(`${pattern} on ${JSON.stringify(input)}: matched=${r.matched}`);
  return r.steps;
}

/* The engine's trace has no step numbers. Load the same source with the counter added to
   each event, then check that the run is otherwise identical to the real engine. */
export function numberedTrace(pattern, input) {
  const src = readFileSync(fileURLToPath(new URL("../engine.js", import.meta.url)), "utf8");
  const patched = src.replace("trace.push({ patternPos, stringPos, action })", "trace.push({ patternPos, stringPos, action, step: steps })");
  if (patched === src) throw new Error("engine.js changed: update numberedTrace()");
  const mod = { exports: {} };
  new Function("module", "exports", patched)(mod, mod.exports);
  const opts = { recordTrace: true, traceCap: 1e6 };
  const a = mod.exports.makeMatcher(opts).run(mod.exports.parse(pattern), input);
  const b = Engine.makeMatcher(opts).run(Engine.parse(pattern), input);
  const plain = a.trace.map(({ patternPos, stringPos, action }) => ({ patternPos, stringPos, action }));
  if (a.steps !== b.steps || JSON.stringify(plain) !== JSON.stringify(b.trace)) throw new Error("numbered trace differs from the engine");
  return a.trace;
}

/* Ways to cut n characters into consecutive groups, in the order a greedy engine tries them. */
export function splits(n) {
  if (n === 0) return [[]];
  const out = [];
  for (let k = n; k >= 1; k--) for (const rest of splits(n - k)) out.push([k, ...rest]);
  return out;
}
/* The same number, counted by the engine: how often it reaches $ with all n a's consumed. */
export function countSplits(n) {
  return numberedTrace("^" + NESTED, attack(n)).filter((e) => e.patternPos === NESTED.length && e.stringPos === n && e.action === "fail").length;
}

export function measure() {
  const nested = {};
  for (let n = 0; n <= 18; n++) nested[n] = steps(NESTED, attack(n), false);
  const capped = run(NESTED, attack(19));
  if (!capped.capped) throw new Error("19 a's no longer reach the cap");

  // steps(n) = 2^(n+4) - (n+2): checked against every measured length before it is used to project.
  const formula = (n) => 2 ** (n + 4) - (n + 2);
  for (const n in nested) if (formula(+n) !== nested[n]) throw new Error("formula does not fit n=" + n);

  for (const n of [4, 5]) if (countSplits(n) !== splits(n).length) throw new Error("split count is wrong for " + n);

  const equals = {};
  for (const n of [20, 40, 80]) equals[n] = steps(EQUALS, "x".repeat(n), false);

  return {
    nested,
    cap: Engine.STEP_CAP,
    projected30: formula(30),
    nestedMatch18: steps(NESTED, "a".repeat(18), true),
    plain18: steps(PLAIN, attack(18), false),
    anchored18: steps(ANCHORED, attack(18), false),
    words18: steps(WORDS, attack(18), false),
    wordsFix18: steps(WORDS_FIX, attack(18), false),
    equals,
    splits4: splits(4),
    splits5: splits(5),
    // Steps spent per starting position on "aaaa!": what is left when the string gets one shorter.
    starts4: [4, 3, 2, 1].map((n) => nested[n] - nested[n - 1]).concat(nested[0]),
    trace4: numberedTrace(NESTED, attack(4)).slice(0, 16),
    patterns: { nested: NESTED, plain: PLAIN, anchored: ANCHORED, equals: EQUALS, words: WORDS, wordsFix: WORDS_FIX },
  };
}
