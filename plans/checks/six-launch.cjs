const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
  });
  try {
    for (const i of [2, 0, 1, 3, 4, 5]) {
      const p = await browser.newPage({
        hasTouch: true,
        viewport: { width: 915, height: 412 },
        reducedMotion: "reduce",
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      const tap = (k, t = "combo") =>
        p
          .locator("[data-" + t + '="' + k + '"]')
          .first()
          .tap({ timeout: 18000 });
      const open = async () => {
        await p.goto("http://127.0.0.1:5697/");
        for (const k of ["Home", "Fight", "combos"]) await tap(k, "ui");
        await tap("open-" + i);
      };
      await open();
      await tap("practice");
      await p.locator(".sb-choices").waitFor();
      assert.equal(
        await p.locator("[data-edit=preset]").inputValue(),
        String(i),
      );
      await open();
      await tap("copy");
      await p.locator("#studioSearch").waitFor();
      await open();
      if (i === 2) {
        await tap("analyze");
        const pair = p.locator("select[name=compare]");
        console.log(await pair.locator("option").allTextContents());
        await pair.selectOption({ index: 2 });
        await tap("100");
        await p
          .getByText(/100 evaluated/)
          .nth(1)
          .waitFor({ timeout: 80000 });
        console.log("compare", await p.locator(".comboResults").innerText());
        await p.screenshot({ path: "qa-temp/six-review/915/compare.png" });
        await open();
      }
      await tap("try");
      await p
        .locator('[data-action="first:0"],[data-action="keepAll"]')
        .first()
        .waitFor({ timeout: 18000 });
      assert.deepEqual(errors, []);
      console.log("PASS", i);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.log(e.message);
  process.exitCode = 1;
});
