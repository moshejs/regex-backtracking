/* chrome.mjs: a small DevTools Protocol client, so the video build needs no npm packages.
   Uses CHROME_PATH, a Playwright headless shell, or an installed Google Chrome. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const root of [join(homedir(), "Library/Caches/ms-playwright"), join(homedir(), ".cache/ms-playwright")]) {
    if (!existsSync(root)) continue;
    const dirs = readdirSync(root).filter((d) => d.startsWith("chromium_headless_shell-")).sort((a, b) => b.split("-")[1] - a.split("-")[1]);
    for (const d of dirs) for (const sub of readdirSync(join(root, d))) for (const bin of ["chrome-headless-shell", "headless_shell"]) {
      const p = join(root, d, sub, bin);
      if (existsSync(p)) return p;
    }
  }
  for (const p of ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"]) if (existsSync(p)) return p;
  throw new Error("No Chromium found. Set CHROME_PATH.");
}

export async function launch() {
  const profile = mkdtempSync(join(tmpdir(), "regex-video-"));
  const proc = spawn(findChrome(), ["--headless", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb",
    "--allow-file-access-from-files", "--js-flags=--stack-size=8000", "--host-resolver-rules=MAP * ~NOTFOUND", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, no) => {
    let buf = "";
    proc.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); });
    proc.on("exit", () => no(new Error("Chromium did not start:\n" + buf)));
  });
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0;
  const waiting = new Map(), listeners = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); } else listeners.forEach((f) => f(d));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });

  return {
    async page(width, height, scale = 1) {
      const { targetId } = await send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      const call = (m, p) => send(m, p, sessionId);
      await call("Page.enable"); await call("Runtime.enable");
      await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
      const evaluate = async (expression) => {
        const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      };
      return {
        evaluate,
        async goto(u) {
          const loaded = new Promise((ok) => { const f = (d) => { if (d.sessionId === sessionId && d.method === "Page.loadEventFired") { listeners.splice(listeners.indexOf(f), 1); ok(); } }; listeners.push(f); });
          await call("Page.navigate", { url: u }); await loaded;
        },
        async png(clip) {
          const r = await call("Page.captureScreenshot", { format: "png", optimizeForSpeed: true, ...(clip ? { clip: { ...clip, scale: 1 }, captureBeyondViewport: true } : {}) });
          return Buffer.from(r.data, "base64");
        },
      };
    },
    close() { return new Promise((ok) => { proc.removeAllListeners("exit"); proc.on("exit", () => { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); ok(); }); proc.kill(); }); },
  };
}
