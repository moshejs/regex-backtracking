/* stage.js: draws any moment of either cut. boot(data, shots) once, then seek(seconds).
   seek is a pure function of time, so frames can be rendered in any order and in parallel. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let V, M, shots = {}, last = "";
  const fmt = (n) => Math.round(n).toLocaleString("en-US");
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const box = (x, y, w, h, html, extra = "", cls = "") => `<div class="abs ${cls}" style="left:${x}px;top:${y}px;${w ? `width:${w}px;` : ""}${h ? `height:${h}px;` : ""}${extra}">${html}</div>`;
  const mid = (y, size, html, o = 1, cls = "") => `<div class="center ${cls}" style="top:${y}px;font-size:${size}px;opacity:${o.toFixed(3)}">${html}</div>`;
  const cell = (ch, cls, w, fs) => `<span class="c ${cls}" style="width:${w}px;height:${Math.round(w * 1.18)}px;font-size:${fs}px">${ch}</span>`;
  const input = (s, w, fs, cls = () => "") => [...s].map((ch, i) => cell(ch, (ch === "!" ? "bang " : "") + cls(i), w, fs)).join("");
  /* pattern with some characters lit: lit = {index: opacity-coloured class} */
  const pat = (p, lit = {}) => `<span class="pat">` + [...p].map((ch, i) => `<span style="${lit[i] ? `background:rgba(255,107,107,${(0.34 * lit[i]).toFixed(3)});` : ""}">${esc(ch)}</span>`).join("") + `</span>`;
  const groups = (sizes, fs, bang = true, ch = "a") => `<span class="split" style="font-size:${fs}px">` + sizes.map((k) => `<span class="g" style="padding:.1em .32em">${ch.repeat(k)}</span>`).join("") + (bang ? `<span class="x">!</span>` : "") + `</span>`;
  const count = (to, p) => fmt(to * Math.pow(clamp(p), 3));

  /* Trace playback: which event is showing at local time t. */
  const NAMES = {
    match: "takes this a",
    "fail1": "! is not an a",
    "fail5": "$ fails: not the end",
    "backtrack1": "inner + stops here",
    "backtrack0": "outer + stops here",
  };
  function tracePos(c) {
    // events 0-7: take the a's; 8: $ fails; 9: give one back; 10-14: second group; 15: $ fails again
    if (c.at(1) < 0) return -1;
    if (c.at(2) < 0) return Math.min(7, Math.floor(c.at(1) / 0.55));
    if (c.at(3) < 0) return 8;
    if (c.at(4) < 0) return 9;
    if (c.at(5) < 0) return Math.min(14, 10 + Math.max(0, Math.floor((c.at(4) - 1.4) / 0.6)));
    return 15;
  }

  function bars(c, x0, y0, w, h, from, upTo, labelFs) {
    const n = 18, max = M.nested[18], bw = w / n;
    let s = `<div class="axis" style="left:${x0}px;top:${y0}px;width:${w}px"></div>`;
    for (let i = 1; i <= n; i++) {
      const p = ease(upTo - i + 1);
      if (p <= 0) continue;
      const bh = Math.max(2, (M.nested[i] / max) * h * p);
      s += `<div class="bar" style="left:${x0 + (i - 1) * bw + 6}px;top:${y0 - bh}px;width:${bw - 12}px;height:${bh}px"></div>`;
      if (labelFs) s += box(x0 + (i - 1) * bw, y0 + 12, bw, 0, i, `text-align:center;font-size:${labelFs}px;opacity:${p}`, "mono mute");
    }
    return s;
  }

  const SCENES = {
    hook(c) {
      const p = M.patterns.nested, run = c.at(2);
      const lift = c.on(2);
      return mid(330 - 170 * lift, 40, `<div class="cells" style="gap:8px">${input("a".repeat(18) + "!", 72, 46)}</div>`, c.on(0))
        + mid(490 - 180 * lift, 130, pat(p), c.on(1))
        + (run >= 0 ? mid(510, 190, `<span class="num bad">${count(M.nested[18], run / 3)}</span>`, c.on(2)) + mid(770, 44, "steps to say no", c.on(2, 0.4), "soft") : "");
    },

    read(c) {
      const p = M.patterns.nested, l = {};
      const w = [c.on(0) * (1 - c.on(1)), c.on(1) * (1 - c.on(2)), c.on(2) * (1 - c.on(3))];
      l[1] = l[2] = w[0]; l[0] = l[3] = l[4] = w[1]; l[5] = w[2];
      const rows = [["a+", "one or more a's"], ["( )+", "one or more of those groups"], ["$", "the string ends here"]];
      return mid(150, 170, pat(p, l), 1)
        + rows.map((r, i) => box(560, 430 + i * 92, 900, 0, `<span class="mono" style="display:inline-block;width:230px;color:var(--accent)">${r[0]}</span><span>${r[1]}</span>`, `font-size:48px;opacity:${(c.on(i) * (1 - c.on(4))).toFixed(3)}`)).join("")
        + mid(530, 40, `<div class="cells" style="gap:6px;align-items:center">${input("a".repeat(18), 52, 34, () => "eaten")}<span class="num good" style="font-size:56px;margin-left:36px">${M.nestedMatch18} steps</span></div>`, c.on(4));
    },

    trace(c) {
      const k = tracePos(c), e = k >= 0 ? M.trace4[k] : null, s = "aaaa!";
      const lit = {};
      if (e) { if (e.patternPos === 1 && e.action === "backtrack") lit[2] = 1; else if (e.patternPos === 0) lit[4] = 1; else lit[e.patternPos] = 1; }
      let label = "";
      if (e) label = k === 9 ? "give one a back" : e.action === "match" ? (k === 10 ? "starts a second group" : NAMES.match) : NAMES[e.action + e.patternPos];
      const tone = !e ? "" : e.action === "fail" ? "bad" : e.action === "match" ? "good" : "warnc";
      const eaten = e ? e.stringPos : 0;
      // Only a match or a failed look touches a character; a "stop" or "$" sits between characters.
      const cls = (i) => (i < eaten ? "eaten" : i === eaten && e ? "cur" : "");
      const grp = k < 0 ? "" : k <= 8 ? "" : k === 9 ? groups([3], 64, false) : groups([3, 1], 64, false);
      return mid(140, 150, pat(M.patterns.nested, lit), 1)
        + mid(400, 40, `<div class="cells" style="gap:16px">${input(s, 124, 78, cls)}</div>`, c.on(0))
        + (e ? mid(575, 56, `<span class="${tone}" style="font-weight:650">${label}</span>`) + mid(655, 36, `<span class="mono mute">step ${e.step}</span>`) : "")
        + (grp ? mid(735, 40, `<div style="display:flex;justify-content:center;align-items:center;gap:28px"><span class="mute" style="font-size:36px">groups so far</span>${grp}</div>`) : "");
    },

    splits(c) {
      const five = c.on(3), tally = c.on(5);
      let s = "";
      if (tally < 1) {
        const o4 = (1 - five) * (1 - tally);
        if (o4 > 0) {
          s += M.splits4.map((g, i) => {
            const show = clamp((c.at(0) - 0.3 - i * 0.22) / 0.25), fail = clamp((c.at(1) - 0.3 - i * 0.3) / 0.2);
            return box(330 + (i % 2) * 700, 210 + Math.floor(i / 2) * 145, 620, 0, `<div class="split" style="gap:34px">${groups(g, 68)}<span class="bad" style="font-size:36px;font-family:var(--sans);font-weight:650;opacity:${fail}">fails</span></div>`, `opacity:${(show * o4).toFixed(3)}`);
          }).join("");
          s += box(1390, 50, 434, 0, `<span class="num">8</span> <span class="soft">ways to cut aaaa</span>`, `font-size:40px;text-align:right;opacity:${(clamp((c.at(0) - 2) / 0.4) * o4).toFixed(3)}`);
        }
        if (five > 0) {
          s += M.splits5.map((g, i) => {
            const show = clamp((c.at(3) - 0.5 - i * 0.14) / 0.25);
            return box(110 + (i % 4) * 440, 220 + Math.floor(i / 4) * 145, 440, 0, groups(g, 44), `opacity:${(show * (1 - tally)).toFixed(3)}`);
          }).join("");
          s += box(1290, 50, 534, 0, `<span class="num">16</span> <span class="soft">ways to cut aaaaa</span>`, `font-size:40px;text-align:right;opacity:${(clamp((c.at(3) - 2.8) / 0.4) * (1 - tally)).toFixed(3)}`);
        }
      }
      if (tally > 0) {
        const max = M.starts4[0];
        const names = ["1st a", "2nd a", "3rd a", "4th a", "! and end"];
        s += M.starts4.map((v, i) => {
          const p = ease((c.at(5) - 0.4 - i * 0.55) / 0.5);
          return box(300, 180 + i * 92, 1400, 0, `<span class="soft" style="display:inline-block;width:390px">start at ${names[i]}</span><span style="display:inline-block;vertical-align:middle;height:44px;border-radius:6px;background:var(--accent);width:${(v / max) * 700 * p}px"></span><span class="num" style="margin-left:22px">${v}</span>`, `font-size:42px;white-space:nowrap;opacity:${(p * tally).toFixed(3)}`);
        }).join("");
        s += mid(690, 96, `<span class="num bad">${M.nested[4]} steps</span>`, c.on(6));
      }
      return s;
    },

    demo(c) { // the page itself, captured by render.mjs; see shotFor()
      return "";
    },

    growth(c) {
      const upTo = c.i === 0 ? c.at(0) * 4 : c.i === 1 ? 12 : c.i === 2 ? 12 + c.at(2) * 3.2 : 18;
      const proj = c.on(3);
      return bars(c, 210, 760, 1500, 560, 0, Math.min(18, upTo), 30)
        + box(210, 812, 1500, 0, "number of a's before the !", "text-align:center;font-size:28px", "mute")
        + (c.at(1) > 0.5 && proj === 0 ? box(210, 640, 990, 0, `12 a's: ${fmt(M.nested[12])} steps`, `text-align:right;font-size:40px;opacity:${c.on(1, 0.5)}`, "num") : "")
        + (upTo >= 18 ? box(1000, 190, 590, 0, `18 a's: ${fmt(M.nested[18])}`, `text-align:right;font-size:40px;opacity:${c.i > 2 ? 1 : ease((c.at(2) - 1.9) / 0.4)}`, "num bad") : "")
        + (proj > 0 ? box(210, 300, 1100, 0, `<div class="num" style="font-size:96px">${fmt(M.projected30)}</div><div class="soft" style="font-size:38px;margin-top:6px">steps for 30 a's, calculated from 2<sup>n+4</sup> − (n + 2)</div>`, `opacity:${proj}`) : "");
    },

    outage(c) {
      const second = c.on(6);
      let s = "";
      if (second < 1) {
        const o = 1 - second;
        const t = [[V.CF.deploy, "new firewall rule starts going out", c.on(1)], [V.CF.kill, "firewall rules engine switched off worldwide", c.on(3)], [V.CF.normal, "traffic and CPU back to expected levels", c.on(3, 0.5)]];
        s += box(200, 160, 1500, 0, "Cloudflare, 2 July 2019", `font-family:var(--serif);font-size:84px;opacity:${(c.on(0) * o).toFixed(3)}`);
        s += t.map((r, i) => box(200, 330 + i * 92, 1500, 0, `<span class="num" style="display:inline-block;width:220px">${r[0]}</span><span class="soft">${r[1]}</span>`, `font-size:46px;opacity:${(r[2] * o).toFixed(3)}`)).join("");
        s += box(200, 640, 1500, 0, `<span class="num bad">CPU nearly 100%</span>`, `font-size:60px;opacity:${(c.on(2) * (1 - c.on(3)) * o).toFixed(3)}`);
        s += box(200, 625, 1500, 0, `<span class="num bad">${V.CF.minutes} minutes down</span>`, `font-size:84px;opacity:${(c.on(3) * (1 - c.on(4)) * o).toFixed(3)}`);
        s += box(200, 640, 1500, 0, `Also: a CPU safeguard removed by mistake`, `font-size:46px;opacity:${(c.on(4, 0.35) * o).toFixed(3)}`);
        s += box(200, 710, 1500, 0, `Also: no staged rollout`, `font-size:46px;opacity:${(c.on(5) * o).toFixed(3)}`);
      }
      if (second > 0) {
        const l = {}, w = c.on(7) * (1 - c.on(8)); l[0] = l[1] = l[2] = l[3] = w;
        s += mid(170, 150, pat(M.patterns.equals, l), second);
        s += mid(450, 40, `<div style="display:flex;justify-content:center;gap:90px">${[[3, 1], [2, 2], [1, 3]].map((g) => groups(g, 80, false, "x")).join("")}</div>`, c.on(7, 0.5) * (1 - c.on(8)));
        const E = Object.entries(M.equals), max = E.at(-1)[1];
        s += E.map(([n, v], i) => { const p = c.on(8, 0.3 + i * 0.7); return box(300, 430 + i * 92, 1400, 0, `<span class="soft" style="display:inline-block;width:250px">${n} x's</span><span style="display:inline-block;vertical-align:middle;height:44px;border-radius:6px;background:var(--accent);width:${(v / max) * 700 * p}px"></span><span class="num" style="margin-left:22px">${fmt(v)} steps</span>`, `font-size:42px;white-space:nowrap;opacity:${p.toFixed(3)}`); }).join("");
        s += mid(725, 32, `Demo engine. Cloudflare's own count for 20 x's was ${fmt(V.CF.steps20)}: engines count steps differently.`, c.on(8, 2.2), "mute");
      }
      return s + `<div class="note">Source: Cloudflare, “Details of the Cloudflare outage on July 2, 2019”, blog.cloudflare.com</div>`;
    },

    fix(c) {
      const P = M.patterns, w = c.on(4);
      let s = "";
      if (w < 1) {
        const o = 1 - w, morph = c.on(1, 0.8), gone = 1 - morph;
        const g = (ch) => `<span style="opacity:${(1 - 0.8 * morph).toFixed(3)};${morph > 0 ? `text-decoration:line-through;text-decoration-color:rgba(255,107,107,${morph});text-decoration-thickness:8px` : ""}">${ch}</span>`;
        s += mid(130, 130, `<span class="pat">${g("(")}a+${g(")")}${g("+")}$</span>`, o);
        const row = (y, p, v, note, op, cls) => box(260, y, 1500, 0, `<span class="pat" style="display:inline-block;width:330px">${esc(p)}</span><span class="num ${cls}" style="display:inline-block;width:560px;text-align:right">${fmt(v)}</span><span class="soft" style="font-size:38px;margin-left:44px">${note}</span>`, `font-size:76px;white-space:nowrap;opacity:${(op * o).toFixed(3)}`);
        s += row(360, P.nested, M.nested[18], "steps", c.on(0, 0.6), "bad") + row(490, P.plain, M.plain18, "same strings match", c.on(2), "good") + row(620, P.anchored, M.anchored18, "whole string only", c.on(3), "good");
        s += mid(775, 32, "Input: eighteen a's and an exclamation mark", c.on(0, 0.6) * o, "mute");
      }
      if (w > 0) {
        const lit = {}, i = P.words.indexOf("\\s?"); lit[i] = lit[i + 1] = lit[i + 2] = c.on(5);
        s += mid(170, 110, pat(P.words, lit), w);
        s += mid(430, 60, `<div style="display:flex;justify-content:center;gap:90px">${groups([4], 80, false)}${groups([2, 2], 80, false)}${groups([1, 3], 80, false)}</div>`, c.on(5, 0.5) * (1 - c.on(6)));
        const f = {}, j = P.wordsFix.indexOf("\\s"); f[j] = f[j + 1] = c.on(6, 0.4);
        s += mid(400, 110, pat(P.wordsFix, f), c.on(6));
        s += mid(590, 96, `<span class="num bad">${fmt(M.words18)}</span> <span class="mute">→</span> <span class="num good">${M.wordsFix18}</span>`, c.on(6, 0.8));
        s += mid(775, 32, "Steps on eighteen a's and an exclamation mark", c.on(6, 0.8), "mute");
      }
      return s;
    },

    spot(c) {
      const rows = [["(a+)+", "a repeat inside a repeat"], ["(\\d|\\w)+", "alternatives that overlap"], [".*.*", "neighbours that overlap"]];
      return rows.map((r, i) => box(240, 170 + i * 135, 1500, 0, `<span class="pat bad" style="display:inline-block;width:520px;font-size:76px">${esc(r[0])}</span><span style="font-size:50px">${r[1]}</span>`, `white-space:nowrap;opacity:${c.on(i)}`)).join("")
        + box(240, 610, 1500, 0, `<span class="good" style="font-weight:650">Can't change the pattern?</span>`, `font-size:50px;opacity:${c.on(3)}`)
        + box(240, 690, 1500, 0, "RE2 or Rust's regex crate, plus a length limit", `font-size:50px;opacity:${c.on(3, 0.5)}`);
    },

    end(c) {
      return mid(200, 120, `<span style="font-family:var(--serif)">Why is my regex slow?</span>`, c.on(0))
        + mid(420, 58, `<span class="mono bad">${V.DEMO_URL}</span>`, c.on(0, 0.4))
        + mid(570, 44, "Eight patterns to fix. Free, in the browser.", c.on(1), "soft")
        + mid(690, 34, "Demo and video source: github.com/moshejs/regex-backtracking", c.on(1, 0.4), "mute");
    },

    /* ---- vertical cut ---- */
    "s-hook"(c) {
      return mid(420, 200, pat(M.patterns.nested), 1)
        + mid(730, 40, `<div class="cells" style="flex-wrap:wrap;gap:10px;width:860px;margin:0 auto">${input("a".repeat(18) + "!", 74, 48)}</div>`, c.on(0, 0.3))
        + (c.at(1) >= 0 ? mid(990, 168, `<span class="num bad">${count(M.nested[18], c.at(1) / 2.6)}</span>`, c.on(1)) + mid(1205, 52, "steps to say no", c.on(1, 0.3), "soft") : "");
    },
    "s-splits"(c) {
      const l = {}; l[1] = l[2] = c.on(0) * (1 - c.on(1)); l[0] = l[3] = l[4] = c.on(1) * (1 - c.on(2));
      const intro = 1 - c.on(2);
      return mid(270, 160, pat(M.patterns.nested, l), 1)
        + (intro > 0 ? mid(700, 40, `<div style="display:flex;justify-content:center">${groups([4], 130)}</div>`, intro * c.on(0) * (1 - c.on(1))) + mid(700, 40, `<div style="display:flex;justify-content:center">${groups([2, 2], 130)}</div>`, intro * c.on(1)) : "")
        + M.splits4.map((g, i) => box(110 + (i % 2) * 460, 560 + Math.floor(i / 2) * 170, 440, 0, `<div style="opacity:${1 - 0.55 * clamp((c.at(3) - 0.2 - i * 0.2) / 0.2)}">${groups(g, 58)}</div>`, `opacity:${clamp((c.at(2) - 0.2 - i * 0.2) / 0.25)}`)).join("")
        + mid(1235, 54, `<span class="bad" style="font-weight:650">8 ways, 8 failures</span>`, c.on(3, 1.4));
    },
    "s-growth"(c) {
      const upTo = c.i === 0 ? c.at(0) * 4.5 : 12 + Math.max(0, c.at(1) - 1) * 3.4;
      const u = Math.min(18, c.i === 0 ? Math.min(12, upTo) : upTo), n = Math.max(1, Math.floor(u));
      return mid(270, 56, `<span class="soft">${n === 1 ? "1 a" : n + " a's"} and a !</span>`)
        + mid(360, 130, `<span class="num bad">${fmt(M.nested[n])}</span>`) + mid(520, 48, "steps", 1, "soft")
        + bars(c, 100, 1240, 880, 600, 0, u, 0);
    },
    "s-outage"(c) {
      return box(100, 380, 880, 0, "Cloudflare", `font-family:var(--serif);font-size:140px;opacity:${c.on(0)}`)
        + box(100, 570, 880, 0, "2 July 2019", `font-size:64px;opacity:${c.on(0, 0.3)}`, "soft")
        + box(100, 760, 880, 0, `${V.CF.minutes} minutes down`, `font-size:100px;opacity:${c.on(1)}`, "num bad")
        + box(100, 1130, 880, 0, "Source: Cloudflare's post-mortem,<br>blog.cloudflare.com", "font-size:38px", "mute");
    },
    "s-fix"(c) {
      const m = c.on(1);
      return mid(330, 160, pat(M.patterns.nested), 1) + mid(530, 100, `<span class="num bad">${fmt(M.nested[18])}</span>`)
        + mid(740, 160, pat(M.patterns.plain), m) + mid(940, 160, `<span class="num good">${M.plain18}</span>`, m) + mid(1140, 44, "steps on the same input", 1, "soft");
    },
    "s-end"(c) {
      return mid(480, 124, `<span style="font-family:var(--serif)">Why is my<br>regex slow?</span>`, 1)
        + mid(900, 52, `<span class="mono bad">moshejs.github.io<br>/regex-backtracking</span>`, 1);
    },
  };

  const shotKeys = [8, 8, 9, 10, 15, 18, 19];

  window.boot = async function (data, images) {
    V = data; M = data.M;
    $("stage").className = V.name;
    for (const [k, src] of Object.entries(images || {})) {
      const img = new Image();
      img.src = src; img.className = "shot"; img.style.opacity = 0;
      $("shots").appendChild(img);
      await img.decode();
      const w = 1720;
      Object.assign(img.style, { width: w + "px", left: "100px", top: "106px" });
      shots[k] = img;
    }
    await document.fonts.ready;
  };

  /* Returns true when the picture changed since the last call. */
  window.seek = function (t) {
    const S = V.scenes.find((s) => t < s.end) || V.scenes[V.scenes.length - 1];
    let i = 0;
    while (i + 1 < S.cues.length && t >= S.cues[i + 1].start) i++;
    const c = { i, at: (k) => t - S.cues[k].start, on: (k, d = 0) => ease((t - S.cues[k].start - d) / 0.45) };
    const q = S.cues.find((x) => t >= x.start && t < x.end);
    let html = SCENES[S.id](c);
    if (V.name === "long" && S.id !== "end") html = `<div class="title">${esc(S.title)}</div>` + html;
    const fade = Math.min(1, (t - S.start) / 0.2 + 0.05, (S.end - t) / 0.2);
    const lines = q ? V.lines[q.text] : [];
    // Captions are split on plain text; put the code styling back afterwards.
    const codes = q ? [...q.text.matchAll(/`([^`]+)`/g)].map((m) => m[1]) : [];
    const cap = lines.map((l) => { let h = esc(l); for (const k of codes) h = h.replace(esc(k), () => `<code>${esc(k)}</code>`); return `<span>${h}</span>`; }).join("<br>");
    const shot = S.id === "demo" ? shotKeys[i] : null;
    const key = html + "|" + cap + "|" + fade + "|" + shot;
    if (key === last) return false;
    last = key;
    $("scene").innerHTML = html;
    $("scene").style.opacity = $("shots").style.opacity = S === V.scenes.at(-1) && t > S.start + 1 ? 1 : fade;
    $("caption").innerHTML = cap;
    for (const k in shots) shots[k].style.opacity = +k === shot ? 1 : 0;
    return true;
  };

  /* Layout check: text that leaves the frame, meets a caption, or is under the size floor. */
  window.audit = function () {
    const W = V.width, H = V.height, floor = V.name === "long" ? 28 : 34, out = [];
    const cap = $("caption").textContent ? $("caption").getBoundingClientRect() : null;
    const seen = [];
    const walk = document.createTreeWalker($("scene"), NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode; if (!n.data.trim()) continue;
      let o = 1; for (let e = n.parentElement; e && e.id !== "scene"; e = e.parentElement) o *= +getComputedStyle(e).opacity;
      if (o < 0.15) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const b = r.getBoundingClientRect(), fs = parseFloat(getComputedStyle(n.parentElement).fontSize), tx = n.data.trim().slice(0, 40);
      if (b.left < 40 || b.right > W - 40 || b.top < 30 || b.bottom > H - 20) out.push(`off frame: ${tx}`);
      if (cap && b.bottom > cap.top + 2 && b.top < cap.bottom && b.right > cap.left && b.left < cap.right) out.push(`under caption: ${tx}`);
      if (fs < floor && n.parentElement.tagName !== "SUP") out.push(`small ${fs}px: ${tx}`);
      for (const s of seen) if (o > 0.5 && s.o > 0.5 && b.left < s.b.right - 3 && b.right > s.b.left + 3 && b.top + b.height * 0.2 < s.b.bottom - s.b.height * 0.2 && b.bottom - b.height * 0.2 > s.b.top + s.b.height * 0.2) out.push(`overlap: ${tx} / ${s.tx}`);
      seen.push({ b, o, tx });
    }
    if (cap && (cap.left < 30 || cap.right > W - 30)) out.push("caption too wide");
    return out;
  };
})();
