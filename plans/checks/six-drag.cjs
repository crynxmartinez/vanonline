const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
  });
  try {
    const p = await b.newPage({
      viewport: { width: 1280, height: 720 },
      reducedMotion: "reduce",
    });
    await p.goto("http://127.0.0.1:5697/");
    const act = (x, t = "ui") =>
      p
        .locator("[data-" + t + "='" + x + "']")
        .first()
        .click({ timeout: 8500 });
    for (let k of ["Home", "Fight", "Challenges", "scenario:2"]) await act(k);
    const src = p.locator(".handCard").first(),
      to = p.locator('[data-action="unit:0:4"]');
    async function drag(target) {
      const a = await src.boundingBox(),
        d = await target.boundingBox();
      await p.mouse.move(a.x + a.width / 2, a.y + 5);
      await p.mouse.down();
      await p.mouse.move(a.x + a.width / 2, a.y - 25, { steps: 3 });
      await p.mouse.move(d.x + d.width / 2, d.y + d.height / 2, { steps: 8 });
      console.log("hint", await p.locator(".dragHint").allTextContents());
      await p.mouse.up();
    }
    const n = await p.locator(".handCard").count();
    await drag(p.locator('[data-action="unit:1:4"]'));
    assert.equal(n, await p.locator(".handCard").count());
    await p.waitForTimeout(400);
    await drag(to);
    await p.waitForTimeout(300);
    console.log((await p.locator("body").innerText()).slice(-320));
    await p.locator('[data-action="do:0"]').waitFor({ timeout: 4500 });
    console.log("PASS drag");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
