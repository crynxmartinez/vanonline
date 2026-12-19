const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
const folder = process.env.SHOT_DIR || "qa-temp/workshop-check";
const widths = process.argv.slice(2).map(Number);
fs.mkdirSync(folder, { recursive: true });
async function fixture() {
  const vite = await import("vite");
  const server = await vite.createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { beginRun, record, reconstruct } =
      await server.ssrLoadModule("/src/records.ts");
    const { builtins } = await server.ssrLoadModule("/src/workshop.ts");
    const { actor, apply, legal } = await server.ssrLoadModule("/src/game.ts");
    const { policy } = await server.ssrLoadModule("/src/ai.ts");
    for (let seed = 1; seed < 60; seed++) {
      const run = beginRun(builtins[0], builtins[1], 1, seed);
      let s = reconstruct(run);
      for (let i = 0; i < 240 && s.phase !== "over"; i++) {
        if (
          !actor(s) &&
          s.steps[0]?.search === "recruit" &&
          s.steps[0].kind === "find"
        )
          return run;
        const m =
          (!actor(s) &&
            legal(s).find(
              (m) => m.effect === "recruit" || m.kind === "pass",
            )) ||
          policy(s, 1);
        record(run, s, m);
        s = apply(s, m);
      }
    }
    throw Error("No legal recruit sequence");
  } finally {
    await server.close();
  }
}
async function run(browser, width, searchRun) {
  const height = { 844: 390, 915: 412, 1280: 720, 1920: 1080 }[width];
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 1000,
    reducedMotion: width === 915 ? "no-preference" : "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.setDefaultTimeout(6000);
  const ui = (k) => '[data-ui="' + k + '"]',
    act = (k) => '[data-action="' + k + '"]',
    first = (s) => page.locator(s).first();
  const tap = async (s) => {
    await page.locator("#app[aria-busy]").waitFor({ state: "detached" });
    if (width < 1000) await first(s).tap();
    else await first(s).click();
  };
  const u = (k) => tap(ui(k)),
    g = (k) => tap(act(k)),
    read = () =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem("vanonline.local.1")),
      );
  const shot = async (name) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((img) => img.decode().catch(() => {})),
      );
    });
    await page.screenshot({
      path: path.join(folder, width + "-" + name + ".png"),
    });
  };
  try {
    await page.goto(process.env.APP_URL || "http://127.0.0.1:4197/");
    await u("Home");
    await u("Decks");
    await u("starters");
    await u("edit:starter0");
    await u("manage");
    await u("rename");
    await page.locator("#name").fill("Azure Flight");
    await u("renameSave");
    await u("save");
    await shot("editor");
    assert.ok(
      await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".workArea .frameName,.cap,.workFoot,.workBar",
          ),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
    );
    assert.ok(await first(ui("plus:1")).isDisabled());
    if (width === 844) {
      await tap('[data-scroll="list"] ' + ui("inspect:9"));
      await u("swap");
    } else {
      await u("swapMenu");
      await u("swap:9");
    }
    await u("plus:10");
    await shot("swap");
    await u("confirmSwap");
    await u("undo");
    await u("redo");
    const draft = (await read()).draft;
    assert.equal(draft.units.find(([k]) => k === 10)[1], 4);
    await page.reload();
    await u("Home");
    await u("Decks");
    await u("recover");
    await u("save");
    await u("back");
    await u("starters");
    await u("edit:starter1");
    await u("equip");
    const saved = await read();
    const [a, b] = saved.decks;
    await shot("decks");
    await u("manage:" + b.id);
    await u("delete");
    await shot("delete");
    await u("cancel");
    assert.equal((await read()).decks.length, 2);
    await u("manage:" + b.id);
    await u("delete");
    await u("remove:" + b.id);
    assert.equal((await read()).equipped, a.id);
    await u("restore");
    assert.deepEqual((await read()).decks, saved.decks);
    assert.equal((await read()).equipped, b.id);
    await u("edit:" + b.id);
    await u("minus:48");
    assert.match(await first(ui("save")).innerText(), /draft copy/i);
    await u("save");
    await u("back");
    assert.equal((await read()).equipped, b.id);
    assert.ok((await read()).decks.length === 3);
    assert.deepEqual((await read()).decks[1], b);
    await u("manage:" + a.id);
    await u("cover");
    await u("cover:2");
    assert.equal((await read()).decks[0].cover, 2);
    await u("edit:" + a.id);
    await page.locator("#studioSearch").fill("abcdefg");
    assert.match(await first(".noResults").innerText(), /No matches/i);
    await u("reset");
    await u("filters");
    await first('[data-studio="grade"]').selectOption("2");
    await u("apply");
    await first('[data-scroll="pool"] button').focus();
    await page.keyboard.press("Enter");
    await first(".studioDialog").waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".studioDialog").count(), 0);
    await u("test");
    await page.evaluate(() =>
      document.querySelector('[data-ui="skipIntro"]')?.click(),
    );
    await first(".arena").waitFor();
    await page.keyboard.press("Escape");
    if (width === 1280) {
      await g("quit");
      await g("forfeit");
      await u("returnEditor");
    } else await g("endTest");
    await first(".workArea").waitFor();
    assert.equal((await read()).equipped, b.id);
    await u("manage");
    await u("delete");
    await u("remove:" + a.id);
    await u("restore");
    await u("new");
    await u("create:Ride3");
    await u("plus:1");
    await u("review");
    await shot("review");
    await u("cancel");
    await u("back");
    await u("leave");
    await page.evaluate((run) => {
      const data = JSON.parse(localStorage.getItem("vanonline.local.1"));
      data.active = run;
      localStorage.setItem("vanonline.local.1", JSON.stringify(data));
    }, searchRun);
    await page.reload();
    await u("Home");
    if (width === 915) {
      await u("Decks");
      await u("edit:" + b.id);
      await u("test");
      await page.evaluate(() =>
        document.querySelector('[data-ui="skipIntro"]')?.click(),
      );
      await first(".arena").waitFor();
      await page.keyboard.press("Escape");
      await g("endTest");
      await u("back");
      await u("Home");
      assert.deepEqual((await read()).active, searchRun);
    }
    await u("resume");
    await first(".pickPanel").waitFor();
    await tap(".pickCard");
    const before = await read();
    await shot("search");
    assert.ok(
      await page.evaluate(() =>
        [".pickTop", ".pickBottom"].every((s) => {
          const rect = document.querySelector(s).getBoundingClientRect();
          return (
            rect.x >= 0 &&
            rect.right <= innerWidth &&
            rect.y >= 0 &&
            rect.bottom <= innerHeight
          );
        }),
      ),
    );
    assert.ok((await page.locator(".pickCard .copyCount").count()) > 0);
    await first("#choiceSearch").fill("xyzzy");
    assert.match(await first(".pickGrid").innerText(), /No matches/i);
    await g("gallery:detail");
    await g("close");
    assert.equal(await first("#choiceSearch").inputValue(), "xyzzy");
    assert.deepEqual((await read()).active.events, before.active.events);
    await first("#choiceSearch").fill("");
    await page
      .locator(".pickGrid")
      .evaluate((el) => (el.scrollTop = el.scrollHeight));
    const y = await first(".pickGrid").evaluate((el) => el.scrollTop);
    await g("gallery:detail");
    await g("close");
    assert.equal(await first(".pickGrid").evaluate((el) => el.scrollTop), y);
    await g("gallery:confirm");
    await first(".unit.target").waitFor();
    assert.equal(
      (await read()).active.events.length,
      before.active.events.length + 1,
    );
    await tap(".unit.target");
    await page.locator("#app[aria-busy]").waitFor({ state: "detached" });
    assert.equal(
      (await read()).active.events.length,
      before.active.events.length + 2,
    );
    if (width === 844) {
      await page.reload();
      await u("Home");
      await u("Decks");
      await u("new");
      await u("create");
      await u("browse:Ride");
      await u("browse:Ride0");
      await u("inspect:3");
      await tap(".studioDialog " + ui("plus:3"));
      await u("save");
      assert.equal((await read()).decks.at(-1).ride[0], 3);
      await u("back");
      await u("edit:" + b.id);
      await page.setViewportSize({ width: 680, height: 330 });
      const pool = first('[data-scroll="pool"]');
      const poolY = await pool.evaluate((el) => {
        el.scrollTop = 150;
        return el.scrollTop;
      });
      assert.ok(poolY > 0);
      await u("switch:list");
      await u("switch:cards");
      assert.equal(await pool.evaluate((el) => el.scrollTop), poolY);
      await pool.evaluate((el) => (el.scrollTop = 0));
      await shot("narrow");
    }
    assert.deepEqual(errors, []);
    console.log(width, "passed");
  } catch (e) {
    await shot("error");
    console.error(width, await first("#app").innerText());
    throw e;
  } finally {
    await page.close();
  }
}
(async () => {
  const searchRun = await fixture();
  const browser = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
    timeout: 35000,
  });
  try {
    for (const w of widths.length ? widths : [844, 915, 1280])
      await run(browser, w, searchRun);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
