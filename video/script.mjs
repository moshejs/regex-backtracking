/* script.mjs: the script of both cuts, and the only place timing comes from.
   Each cue is one caption. `text` is burned in and written to the .srt; `say` is the line to
   read aloud when it differs (patterns and symbols spelled out). A cue lasts as long as it takes
   to say at WPM, or to read at CPS, whichever is longer. Backticks mark code. */
import { measure } from "./measure.mjs";

export const FPS = 30;
const WPM = 168;
const CPS = 17;

export const M = measure();
export const fmt = (n) => n.toLocaleString("en-US");

/* Cloudflare's own figures, from its post-mortem (checked 2026-12-22). */
export const CF = {
  url: "https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/",
  minutes: 27,
  deploy: "13:42",
  kill: "14:07",
  normal: "14:09",
  steps20: 4067,
};
export const DEMO_URL = "moshejs.github.io/regex-backtracking";

const N18 = fmt(M.nested[18]);

const long = [
  { id: "hook", title: "Six characters, four million steps", cues: [
    { text: "Here are nineteen characters: eighteen letter a's and an exclamation mark." },
    { text: "And here is a regular expression, six characters long." },
    { text: `To decide they don't match, a simple backtracking engine takes ${N18} steps.`, say: "To decide they don't match, a simple backtracking engine takes more than four million steps." },
    { text: "This is where those steps come from, and how to get rid of them." },
  ] },
  { id: "read", title: "Reading the pattern", cues: [
    { text: "Read it from the inside out. `a+` means one or more a's.", say: "Read it from the inside out. a plus means one or more a's." },
    { text: "The parentheses make a group. The second plus says: one or more groups." },
    { text: "And the dollar sign says the string has to end right there." },
    { text: "So it looks for a run of a's at the end of the string. That's all." },
    { text: `Give it eighteen a's and nothing else, and it says yes in ${M.nestedMatch18} steps.` },
  ] },
  { id: "trace", title: "What backtracking is", cues: [
    { text: "Now make it fail. Four a's, then an exclamation mark." },
    { text: "The inner plus is greedy: it takes all four a's, then `$` checks for the end.", say: "The inner plus is greedy. It takes all four a's, then the dollar sign checks for the end." },
    { text: "It isn't the end. There's an exclamation mark in the way." },
    { text: "So the engine gives back one a and looks for another route. That's backtracking." },
    { text: "On its own that's normal. But here, the returned a can start a second group." },
    { text: "Three a's, then one. Same letters, same exclamation mark, same failure." },
  ] },
  { id: "splits", title: "Why the count explodes", cues: [
    { text: "Four a's can be cut into groups in eight different ways." },
    { text: "Every one of them ends at the same exclamation mark, and every one fails." },
    { text: "The engine doesn't know they're equivalent, so it tries all eight." },
    { text: "Add a fifth a. It can join the last group or start a new one: sixteen ways." },
    { text: "Every extra letter doubles it again." },
    { text: "Then it starts over from the second a, and the third, and so on." },
    { text: `Five characters of input, ${M.nested[4]} steps.` },
  ] },
  { id: "demo", title: "Watching it in the demo", cues: [
    { text: "This is the demo: a small regex engine, written by hand, that counts every step." },
    { text: `Eight a's and the exclamation mark: ${fmt(M.nested[8])} steps.`, say: "Eight a's and the exclamation mark: about four thousand steps." },
    { text: `Nine: ${fmt(M.nested[9])}.`, say: "Nine: about eight thousand." },
    { text: `Ten: ${fmt(M.nested[10])}. One more letter, twice the work.`, say: "Ten: about sixteen thousand. One more letter, twice the work." },
    { text: `Fifteen: ${fmt(M.nested[15])}.`, say: "Fifteen: more than half a million." },
    { text: `Eighteen: ${N18}.`, say: "Eighteen: more than four million." },
    { text: "At nineteen, it hits the demo's five million step limit and gives up." },
  ] },
  { id: "growth", title: "Why tests miss it", cues: [
    { text: "Here are the same counts on an ordinary scale." },
    { text: "Up to about twelve letters, you can't see anything wrong. Neither can a test." },
    { text: "Then a slightly longer string arrives." },
    { text: `At thirty a's it would be about ${Math.round(M.projected30 / 1e9)} billion steps. That one is calculated, not run.` },
  ] },
  { id: "outage", title: "Cloudflare, 2 July 2019", cues: [
    { text: "Backtracking has taken down real systems. On July 2nd, 2019, it was Cloudflare." },
    { text: `At ${CF.deploy} UTC, a new firewall rule started going out worldwide.`, say: "At thirteen forty-two U T C, a new firewall rule started going out worldwide." },
    { text: "It contained a regex that backtracked enormously, and CPUs went to nearly 100%." },
    { text: `By its own post-mortem, Cloudflare's service was down for ${CF.minutes} minutes.` },
    { text: "The regex wasn't the only cause. A CPU safeguard had been removed by mistake," },
    { text: "and the rule went everywhere at once, with no staged rollout." },
    { text: "Cloudflare boiled the critical part down to this: `.*.*=.*`", say: "Cloudflare boiled the critical part down to this: dot star, dot star, equals, dot star." },
    { text: "Two neighbours that can match the same characters, and share them out many ways." },
    { text: "This one grows more slowly: double the input, about seven times the steps." },
    { text: "That isn't doubling with every letter, but it was still enough." },
  ] },
  { id: "fix", title: "Fixing a pattern", cues: [
    { text: "The fix is one idea: leave only one way to match each character." },
    { text: "In our pattern the outer group adds nothing. Remove it, and you get `a+$`.", say: "In our pattern the outer group adds nothing. Remove it, and you get a plus, dollar." },
    { text: `It accepts the same strings. The same input now takes ${M.plain18} steps.` },
    { text: `If you mean the whole string, say so with a caret at the front: ${M.anchored18} steps.` },
    { text: "Real patterns hide it better. This one reads words with optional spaces." },
    { text: "Because the space is optional, one long word can be cut up just like our a's." },
    { text: `Make the space required between words: ${fmt(M.words18)} steps become ${M.wordsFix18}.`, say: `Make the space required between words: three million steps become ${M.wordsFix18}.` },
  ] },
  { id: "spot", title: "What to look for", cues: [
    { text: "So look for a repeat inside a repeat, over the same characters." },
    { text: "Look for alternatives inside a repeat that can match the same text." },
    { text: "And look for neighbouring repeats that overlap." },
    { text: "If you can't control the pattern, use an engine that never backtracks," },
    { text: "like RE2 or Rust's regex crate, and limit the length of the input.", say: "like R E 2 or Rust's regex crate, and limit the length of the input." },
  ] },
  { id: "end", title: "Try it yourself", cues: [
    { text: "The demo is free and runs in your browser. Paste in a pattern and watch it count." },
    { text: "There are also eight broken patterns to fix, graded by the same engine." },
  ] },
];

const short = [
  { id: "s-hook", title: "Hook", cues: [
    { text: "This regex is six characters long." },
    { text: `On this input it takes ${N18} steps to say no.`, say: "On this input it takes more than four million steps to say no." },
  ] },
  { id: "s-splits", title: "Why", cues: [
    { text: "The inner plus takes a run of a's." },
    { text: "The outer plus lets it cut that run into groups." },
    { text: "Four a's can be cut eight ways, and the engine tries them all." },
    { text: "Every one fails at the exclamation mark." },
  ] },
  { id: "s-growth", title: "Growth", cues: [
    { text: "One more letter, twice the work." },
    { text: "Short tests look fine. Then a longer string arrives." },
  ] },
  { id: "s-outage", title: "Cloudflare", cues: [
    { text: "In 2019, a regex that backtracked enormously" },
    { text: `helped take Cloudflare down for ${CF.minutes} minutes.` },
  ] },
  { id: "s-fix", title: "Fix", cues: [
    { text: "The fix: leave only one way to match each character." },
    { text: `Drop the outer group. Same answers, ${M.plain18} steps.` },
  ] },
  { id: "s-end", title: "Try it", cues: [
    { text: "Try your own pattern in the free demo." },
  ] },
];

/* ---- timing ---- */
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "- - twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
export function numberWords(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
  if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " and " + numberWords(n % 100) : "");
  for (const [v, w] of [[1e6, "million"], [1e3, "thousand"]])
    if (n >= v) return numberWords(Math.floor(n / v)) + " " + w + (n % v ? " " + numberWords(n % v) : "");
}
export const plain = (s) => s.replaceAll("`", "");
/* Years are read as years; every other figure is spelled out so its real length counts. */
export const spoken = (cue) => plain(cue.say || cue.text)
  .replace(/\b2019\b/g, "twenty nineteen").replace("2nd", "second").replace("100%", "a hundred percent")
  .replace(/\d[\d,]*/g, (d) => numberWords(+d.replaceAll(",", "")));

function cueSeconds(cue) {
  const wordCount = spoken(cue).split(/[\s-]+/).length;
  return Math.max(1.7, wordCount / (WPM / 60) + 0.45, plain(cue.text).length / CPS);
}

function schedule(scenes) {
  let f = 0; // whole frames, so captions and picture cannot drift apart
  return scenes.map((s) => {
    const start = f;
    f += Math.round(0.35 * FPS);
    const cues = s.cues.map((c) => {
      const from = f;
      f += Math.round(cueSeconds(c) * FPS);
      return { text: c.text, say: spoken(c), start: from / FPS, end: f / FPS };
    });
    f += Math.round((s.id.endsWith("end") ? 2.2 : 0.55) * FPS);
    return { id: s.id, title: s.title, start: start / FPS, end: f / FPS, cues };
  });
}

function cut(name, width, height, scenes) {
  const timed = schedule(scenes);
  return { name, width, height, fps: FPS, scenes: timed, duration: timed.at(-1).end, M, CF, DEMO_URL };
}
export const CUTS = {
  long: cut("long", 1920, 1080, long),
  short: cut("short", 1080, 1920, short),
};

/* ---- text outputs ---- */
const pad = (n, w = 2) => String(n).padStart(w, "0");
const srtTime = (s) => { const ms = Math.round(s * 1000); return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`; };
export const clock = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s) % 60)}`;

/* At most two lines, split as evenly as the words allow. */
export function captionLines(text) {
  const t = plain(text);
  if (t.length <= 42) return [t];
  const w = t.split(" ");
  let best = null;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(" "), b = w.slice(i).join(" "), m = Math.max(a.length, b.length);
    if (!best || m < best.m) best = { m, lines: [a, b] };
  }
  return best.lines;
}
export function srt(c) {
  let i = 0;
  return c.scenes.flatMap((s) => s.cues).map((q) => `${++i}\n${srtTime(q.start)} --> ${srtTime(q.end)}\n${captionLines(q.text).join("\n")}\n`).join("\n");
}
export function narration(c) {
  const head = `# Narration script: ${c.name} cut (${clock(c.duration)})\n\nGenerated by \`node video/render.mjs --text\`. Read each line inside its slot. The picture is already\ntimed to these slots, so a line that starts on its timecode stays in sync.\n`;
  return head + c.scenes.map((s) => `\n## ${clock(s.start)} ${s.title}\n\n| Start | Seconds | Line |\n|---|---|---|\n` + s.cues.map((q) => `| ${clock(q.start)}.${Math.floor((q.start % 1) * 10)} | ${(q.end - q.start).toFixed(1)} | ${q.say} |`).join("\n") + "\n").join("");
}
export function youtube() {
  const c = CUTS.long;
  return `# Upload text

Generated by \`node video/render.mjs --text\`.

## Long cut

**Title:** Why is my regex slow? Catastrophic backtracking, step by step

**Description:**

\`\`\`text
Six characters of regex, nineteen characters of input, ${N18} steps to say "no match". This video shows where those steps come from, how a regex that backtracked too much helped take Cloudflare down for ${CF.minutes} minutes in 2019, and how to fix one.

Try the demo: https://${DEMO_URL}/
Source for the demo and this video: https://github.com/moshejs/regex-backtracking

Chapters
${c.scenes.map((s) => `${clock(s.start)} ${s.title}`).join("\n")}

About the numbers
Step counts come from the demo's own hand-written backtracking engine. Other regex engines count steps differently, and some optimise patterns like these away. The figure for thirty a's is calculated from the measured growth, not run.

Source for the outage: Cloudflare, "Details of the Cloudflare outage on July 2, 2019"
${CF.url}

The script and animation were generated with Claude Code and rendered from code.
\`\`\`

**Captions:** upload \`text/long.srt\` (English). They are also burned into the picture.

## Vertical cut

**Title:** This 6-character regex takes ${(M.nested[18] / 1e6).toFixed(1)} million steps

**Description:**

\`\`\`text
Why ${M.patterns.nested} explodes, and the one-line fix. Demo: https://${DEMO_URL}/
Outage source: ${CF.url}
Script and animation generated with Claude Code. Step counts measured with the demo's engine.
\`\`\`
`;
}
