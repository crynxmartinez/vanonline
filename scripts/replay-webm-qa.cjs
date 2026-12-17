// Run npm run build, then node scripts/replay-webm-qa.cjs [--player].
// Use a fresh headless Opera GX profile. Auto-select only the synthetic local test tab.
require("tsx/cjs");
const fs = require("fs"),
  assert = require("node:assert/strict");
const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    process.env.USERPROFILE +
      "/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const {
  beginRun,
  reconstruct,
  record,
  finish,
  fresh,
} = require("../src/records.ts");
const { apply } = require("../src/game.ts");
const { policy } = require("../src/ai.ts");
const { builtins } = require("../src/workshop.ts");
fs.mkdirSync("qa-temp", { recursive: true });
const toolbar = process.argv.includes("--player");
const data = fresh();
const run = beginRun(builtins[0], builtins[1], 1, toolbar ? 13 : 7);
let s = reconstruct(run);
for (let i = 0; i < 60 && s.phase !== "over"; i++) {
  const move = policy(s, 1);
  run.elapsed += 950;
  record(run, s, move);
  s = apply(s, move);
  if (
    toolbar
      ? run.events.some((e) => e.move.kind === "guard") &&
        s.phase === "battle" &&
        !s.attack
      : s.battles?.length && s.phase !== "damage"
  )
    break;
}
finish(data, run, s);
console.log(
  "match",
  run.events.map((e) => e.move.kind).join(","),
  s.battles?.length,
);
(async () => {
  const { preview } = await import("vite");
  const server = await preview({
    preview: { host: "127.0.0.1", port: 4279, open: false },
  });
  let browser;
  try {
    browser = await chromium.launch({
      executablePath:
        process.env.OPERA_GX_PATH ||
        process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
      headless: true,
      args: [
        "--window-size=1920,1150",
        "--screen-info={1920x1200}",
        "--auto-select-tab-capture-source-by-title=VanOnline-WebM-local-only",
        "--enable-usermedia-screen-capturing",
      ],
    });
    const page = await browser.newPage({
      viewport: toolbar
        ? { width: 1750, height: 1030 }
        : { width: 667, height: 375 },
      hasTouch: true,
      acceptDownloads: true,
    });
    page.setDefaultTimeout(30000);
    // Element Capture is clipped to the native browser surface even when the viewport is emulated.
    if (toolbar) {
      const cdp = await page.context().newCDPSession(page);
      const { windowId } = await cdp.send("Browser.getWindowForTarget");
      await cdp.send("Browser.setWindowBounds", {
        windowId,
        bounds: { width: 1920, height: 1150 },
      });
    }
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 140));
    });
    const errs = [];
    page.on("pageerror", (e) => {
      console.error(e);
      errs.push(e.message);
    });
    await page.route("**/api/**", (r) => r.abort());
    await page.addInitScript(() => {
      const devices = navigator.mediaDevices,
        capture = devices.getDisplayMedia.bind(devices);
      devices.getDisplayMedia = async (opts) => {
        const stream = await capture(opts);
        window.qaTrack = stream.getVideoTracks()[0];
        return stream;
      };
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.evaluate(
      (data) => localStorage.setItem("vanonline.local.1", JSON.stringify(data)),
      data,
    );
    await page.reload();
    const tap = async (key) =>
      page
        .locator('[data-ui="' + key + '"]')
        .first()
        .tap();
    const shot = async (n) =>
      page.screenshot({ path: "qa-temp/video-" + n + ".png" });
    await page.evaluate(() => (document.title = "VanOnline-WebM-local-only"));
    await tap("Home");
    await tap("Player");
    await tap("History");
    await page.evaluate(() => document.fonts.ready);
    await shot("history");
    const download = async (press, label) => {
      const started = Date.now();
      const waiting = page.waitForEvent("download", { timeout: 200000 }).then(
        (d) => ({ d }),
        (e) => ({ e }),
      );
      await press();
      await page.locator(".startVideo").tap();
      await page.waitForTimeout(3900);
      await shot("progress");
      console.log(await page.locator(".videoExport").textContent());
      const res = await Promise.race([
        waiting,
        page
          .locator(".videoExport h2")
          .filter({ hasText: "Recording stopped" })
          .waitFor({ timeout: 205000, state: "attached" })
          .then(() => ({ error: true })),
      ]);
      if (!res.d)
        throw Error(
          (await page.locator("body").innerText()).slice(-460) + " " + res.e,
        );
      const { d } = res;
      console.log("file", d.suggestedFilename(), Date.now() - started);
      assert.match(d.suggestedFilename(), /\.webm$/);
      const path = "qa-temp/" + label + ".webm";
      await d.saveAs(path);
      const buf = fs.readFileSync(path);
      assert.equal(buf.readUInt32BE(), 0x1a45dfa3);
      console.log("bytes", buf.length);
      return buf;
    };

    await tap("video:0");
    await page.locator(".startVideo").tap();
    await page.locator("iframe").waitFor({ timeout: 20000 });
    await page.waitForTimeout(1200);
    await page.locator(".cancelVideo").tap();
    assert.equal(await page.locator(".videoExport").count(), 0);

    assert.equal(await page.evaluate(() => window.qaTrack.readyState), "ended");
    await tap("video:0");
    await page.locator(".startVideo").tap();
    await page.locator("iframe").waitFor();
    await page.evaluate(() => window.qaTrack.dispatchEvent(new Event("mute")));
    await page.getByText("The browser interrupted", { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => window.qaTrack.readyState), "ended");
    await page.locator(".cancelVideo").tap();
    let buf;
    if (!toolbar) buf = await download(() => tap("video:0"), "phone-match");
    await tap("watch:0");
    await page.locator("#scrub").waitFor();
    await page.locator("#scrub").evaluate((e) => {
      e.value = "15";
      e.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForTimeout(500);
    if (toolbar) {
      await page.locator('[data-action="speed"]').tap();
      buf = await download(
        () => page.locator('[data-action="video"]').tap(),
        "real-match",
      );
      assert.equal(await page.locator("#scrub").inputValue(), "15");
    }
    assert.equal(await page.evaluate(() => window.qaTrack.readyState), "ended");
    await page.locator("#scrub").evaluate((e) => {
      e.value = e.max;
      e.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForTimeout(900);
    const reference = await page
      .locator(".arena")
      .screenshot({ path: "qa-temp/video-compare.png" });
    await page.route("**/export.webm", (r) =>
      r.fulfill({ body: buf, contentType: "video/webm" }),
    );
    await page.setViewportSize({ width: 1556, height: 720 });
    await page.setContent(
      "<style>body{margin:0}</style><video muted playsinline></video>",
    );
    const meta = await page.evaluate(async () => {
      const v = document.querySelector("video");
      v.src = URL.createObjectURL(await (await fetch("/export.webm")).blob());
      await v.play();
      v.pause();
      return [v.videoWidth, v.videoHeight, v.duration];
    });
    console.log("decoded", meta);
    assert.deepEqual(meta.slice(0, 2), [1556, 720]);
    const duration = meta[2],
      mid = duration * 0.67;
    assert.ok(duration > 6);
    for (const [name, time] of [
      ["start", 0.1],
      ["battle", mid],
      ["end", duration - 1],
    ]) {
      await page.evaluate(
        (time) =>
          new Promise((ok, fail) => {
            const v = document.querySelector("video");
            v.onseeked = () => ok();
            v.onerror = fail;
            v.currentTime = time;
          }),
        time,
      );
      const png = await page.evaluate(() => {
        const v = document.querySelector("video"),
          c = document.createElement("canvas");
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext("2d").drawImage(v, 0, 0);
        return c.toDataURL();
      });
      fs.writeFileSync(
        "qa-temp/video-" + name + ".png",
        Buffer.from(png.split(",")[1], "base64"),
      );
    }
    assert.ok(
      !fs
        .readFileSync("qa-temp/video-start.png")
        .equals(fs.readFileSync("qa-temp/video-end.png")),
    ); // Compare the actual field on the final video frame with the replay player.
    // Ignore replay buttons and the bottom row of transport controls.
    const error = await page.evaluate(async (data) => {
      const img = new Image();
      img.src = "data:image/png;base64," + data;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 216;
      c.height = 100;
      const x = c.getContext("2d", { willReadFrequently: true });
      const pixels = (source) => {
        x.drawImage(source, 0, 0, 216, 100);
        return x.getImageData(15, 4, 186, 76).data;
      };
      const a = pixels(img),
        b = pixels(document.querySelector("video"));
      return a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
    }, reference.toString("base64"));
    console.log("Mean pixel difference from in-game replay", error);
    assert.ok(error < 13);
    assert.deepEqual(errs, []);
    console.log("PASS");
  } finally {
    await browser?.close();
    server.httpServer.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
