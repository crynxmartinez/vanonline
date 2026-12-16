const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    process.env.USERPROFILE +
      "/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.resolve("qa-temp/workshop-" + Date.now());
fs.mkdirSync(dir, { recursive: true });
console.log("Evidence", dir);
async function journey(browser, viewport) {
  const { width } = viewport;
  const p = await browser.newPage({
    viewport,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await p.route("**/api/**", (r) => r.abort());
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const read = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem("vanonline.local.1")));
  const tap = async (selector) => {
    await p.locator("#app[aria-busy]").waitFor({ state: "detached" });
    await p.locator(selector).first().tap();
  };
  const ui = (name) => tap('[data-ui="' + name + '"]:visible');
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(dir, width + "-" + name + ".png") });
  };
  const pool = "[data-scroll=pool]";
  const actionable = pool + ' [data-ui^="plus:"]:enabled';
  try {
    await p.goto("http://127.0.0.1:5247/");
    await p.waitForSelector("[data-ui=Home]", { timeout: 35000 });
    await ui("Home");
    await ui("Decks");
    await ui("starters");
    await ui("edit:starter1");
    const before = (await read()).draft;
    await shot("editor");
    for (const grade of [1, 2, 3]) {
      if (width <= 760) await ui("switch:list");
      if (grade === 1) await ui("browse:Ride");
      await ui("browse:Ride" + grade);
      await tap(actionable);
      const d = (await read()).draft;
      assert.notEqual(d.ride[grade], before.ride[grade]);
    }
    const draft = (await read()).draft;
    if (width <= 760) await ui("switch:list");
    await ui("browse:Main");
    if (width <= 760) await ui("switch:list");
    await tap('[data-scroll=list] [data-ui^="minus:"]:enabled');
    await ui("review");
    await shot("repair");
    await ui("fix:0");
    const short = (await read()).draft;
    const [key] = draft.units.find(
      ([k, n]) => short.units.find(([v]) => k === v)?.[1] !== n,
    );
    await ui("plus:" + key);
    if (width <= 760) await ui("switch:list");
    await ui("swapMenu");
    await tap('.studioDialog [data-ui^="swap:"]');
    await tap(actionable);
    await p.waitForSelector(".swapPair");
    await shot("swap");
    await ui("cancel");
    await ui("cancelSwap");
    await ui("analysis");
    await shot("analysis");
    await ui("draftAnalyze");
    assert.match(
      await p.locator("[name=build] option:checked").textContent(),
      /^Draft/,
    );
    assert.match(
      await p.locator("[name=compare] option:checked").textContent(),
      /Kagero/,
    );
    await tap('[data-combo="100"]');
    await p.waitForSelector(".comboResults section:nth-child(2)", {
      timeout: 80000,
    });
    await shot("compare");
    await tap("[data-combo=back]");
    await ui("analysis");
    await ui("practiceDraft");
    await p.waitForSelector(".sb");
    await shot("sandbox");
    assert.match(
      await p.locator("[data-edit=preset] option:checked").textContent(),
      /Kagero copy/,
    );
    await tap("[data-sb=exit]");
    await ui("test");
    await p.waitForSelector(".versus");
    assert.match(await p.locator(".versus").textContent(), /Kagero copy/);

    await p.keyboard.press("Escape");
    await ui("undo");
    assert.deepEqual((await read()).draft, short);
    await ui("redo");
    await ui("save");
    await ui("equip");
    await p.reload();
    await ui("Home");
    const saved = await read();
    assert.deepEqual(
      saved.decks.find((x) => x.id === saved.equipped).ride,
      draft.ride,
    );
    const line = await p
      .locator(".fan [data-art-key]")
      .evaluateAll((nodes) => nodes.map((n) => +n.dataset.artKey));
    assert.deepEqual(
      line,
      [2, 3, 1].map((i) => draft.ride[i]),
    );
    await shot("home");
    assert.deepEqual(errors, []);
    console.log(width, "PASS", line);
  } catch (e) {
    await shot("error");
    console.log((await p.locator("body").innerText()).slice(-650), errors);
    throw e;
  } finally {
    await p.close();
  }
}
(async () => {
  const { createServer } = await import("vite");
  const server = await createServer({
    envFile: false,
    cacheDir: "qa-temp/workshop-vite2",
    server: {
      host: "127.0.0.1",
      port: 5247,
      strictPort: true,
      hmr: false,
      watch: null,
    },
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({
      executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
      headless: true,
      timeout: 60000,
    });
    for (const [width, height] of [
      [844, 390],
      [667, 375],
      [1280, 720],
    ])
      await journey(browser, { width, height });
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
