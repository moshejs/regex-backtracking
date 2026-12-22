# The explainer video

A video about catastrophic backtracking, rendered from code: a 16:9 cut (1920×1080, just under five
minutes) and a 9:16 cut (1080×1920, under one minute). Script and animation were generated with
Claude Code. The step counts are measured by running `engine.js` at build time.

```bash
node video/render.mjs --out ../video-out               # both cuts, .srt files, poster frames
node video/render.mjs --out ../video-out --cut short   # one cut
node video/render.mjs --out ../video-out --stills 4    # a PNG every 4 seconds
node video/render.mjs --out ../video-out --audit       # look for overlaps, clipped or small text
node video/render.mjs --text                           # rewrite video/text/ only
```

Needs Node 22 or later, `ffmpeg` with libx264, and a Chromium (a Playwright headless shell or Google
Chrome is found automatically; otherwise set `CHROME_PATH`). No npm packages and no network. The
rendered files are not committed. Fonts are the system ones, so a render on Linux looks slightly
different from one on a Mac.

| File | What it does |
|---|---|
| `script.mjs` | the words, timing, Cloudflare's figures and the generated text files |
| `measure.mjs` | every step count, from `engine.js`; stops the build if one stops adding up |
| `stage.html`, `stage.js`, `stage.css` | draw any moment as a function of time |
| `render.mjs`, `chrome.mjs` | photograph each frame and encode it |
| `text/` | generated: captions, narration script, upload text |

The demo scene is the real page, driven and captured during the build. The build fails if the page
shows a count that differs from the measured one.

## Adding a voice

The video has a silent audio track and burned-in captions, so it works without sound. To narrate it,
read `text/narration-long.md` against the timecodes, record one file that starts at 0:00, then:

```bash
node video/render.mjs --out ../video-out --cut long --audio take.wav
```

## Source for the outage

Cloudflare, [Details of the Cloudflare outage on July 2, 2019](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/):
27 minutes, 13:42 / 14:07 / 14:09 UTC, the `.*.*=.*` simplification, 4,067 steps on twenty x's, the
removed CPU protection and the missing staged rollout. Checked 2026-12-22.
