// Use the isolated Vite runner in six-vite.mjs. Only this page gets the test fixture.
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
  });
  try {
    const page = await browser.newPage({
      hasTouch: true,
      reducedMotion: "reduce",
    });
    const errors = [];
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/\/src\/main.ts(\?.*)?$/, async (route) => {
      const response = await route.fetch();
      const fixture = `
        window.setupGuard = async () => {
          const engine = await import('/src/game.ts');
          const state = engine.start("Royal Paladin", 7, 1);
          state.phase = "battle";
          state.turn = 7;
          state.players[0].field[1] = engine.ready({key:3002, id:"defender"});
          state.players[1].field[1] = engine.ready({key:4, id:"attacker"});
          state.players[0].hand = ["first","second"].map(id=>({key:3011,id}));
          resetMatch();
          root.className = "";
          game = engine.apply(state,{kind:"strike",from:1,to:1,boost:false});
          render(game);
        };
        window.guardStatus=()=>[game.attack.blocked,game.players[0].hand.length,game.players[0].drop.length];
      `;
      await route.fulfill({
        response,
        body: (await response.text()) + fixture,
      });
    });
    await page.goto("http://127.0.0.1:5697/");
    await page.waitForFunction(() => !!window.setupGuard);
    const tap = (action) =>
      page
        .locator('[data-action="' + action + '"]')
        .first()
        .tap();
    for (const [width, height] of [
      [844, 390],
      [915, 412],
      [1280, 720],
      [1920, 1080],
      [667, 375],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => window.setupGuard());
      await page.evaluate(() => document.fonts.ready);
      const choose = async () => {
        await tap("hand:first");
        await tap("do:0");
        await tap("hand:second");
        await page.locator('[data-action="confirmDiscard"]').waitFor();
      };
      await choose();
      await page.screenshot({ path: "qa-temp/guard-" + width + ".png" });
      const rects = await page
        .locator(".resolving .mini")
        .evaluateAll((buttons) =>
          buttons.map((b) => {
            const r = b.getBoundingClientRect();
            const arena = b.closest(".arena").getBoundingClientRect();
            return {
              button: b.textContent,
              height: r.height,
              clearance: arena.bottom - r.bottom,
              clickable: b.contains(
                document.elementFromPoint(
                  r.x + r.width / 2,
                  r.y + r.height / 2,
                ),
              ),
            };
          }),
        );
      console.log(width, rects);
      assert.equal(rects.length, 2);
      assert(
        rects.every((b) => b.clearance >= 0 && b.clickable && b.height >= 40),
      );
      await page.locator('.resolving [data-action="close"]').tap();
      assert.deepEqual(await page.evaluate(() => window.guardStatus()), [
        false,
        2,
        0,
      ]);
      await choose();
      await tap("confirmDiscard");
      assert.deepEqual(await page.evaluate(() => window.guardStatus()), [
        true,
        0,
        1,
      ]);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
