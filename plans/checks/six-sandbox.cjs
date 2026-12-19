const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
  });
  const p = await b.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (key, at = "sb") =>
    p
      .locator("[data-" + at + '="' + key + '"]')
      .first()
      .tap({ timeout: 14000 });
  const screenshot = (n) =>
    p.screenshot({ path: "qa-temp/six-review/844/sandbox-" + n + ".png" });
  const list = () => p.locator(".sb-choices button").allInnerTexts();
  const pick = async (re) => {
    const choices = await list();
    console.log(choices.slice(0, 4));
    const idx = choices.findIndex((s) => re.test(s));
    if (idx === -1) throw Error("Missing " + re);
    await p.locator(".sb-choices button").nth(idx).tap();
  };
  try {
    await p.goto("http://127.0.0.1:5697");
    for (const s of ["Home", "Fight", "combos"]) await click(s, "ui");
    await click("practice", "combo");
    await p.locator(".sb-choices").waitFor();
    await screenshot("ready");
    const move = async () => {
      await pick(/boost 19/i);
      await pick(/no guard/i);
    };
    const drives = async () => {
      for (let i = 0; i < 2; i++) {
        await pick(/reveal/i);
        await pick(/collect/i);
      }
    };
    await move();
    await drives();
    await screenshot("flip");
    await pick(/damage/i);
    await pick(/damage/i);
    for (let i = 0; i < 2; i++) await pick(/./);
    await pick(/reveal/i);
    await pick(/collect/i);
    assert((await list()).some((s) => /boost 22/i.test(s)));
    await screenshot("stood");
    await click("undo");
    await click("retry");
    await pick(/boost 19/i);
    await pick(/guard \+10/i);
    await pick(/confirm guard/i);
    await drives();
    assert(!(await list()).some((s) => /damage|boost 22/i.test(s)));
    await screenshot("guarded");
    await click("retry");
    await click("share");
    await click("save");
    await click("export");
    const code = await p.locator("textarea").inputValue();
    assert(code.length > 60);
    await click("import");
    await p.locator(".sb-choices").waitFor();
    for (const index of [0, 1, 2, 3, 4, 5]) {
      await p.locator("[data-edit=preset]").selectOption(String(index));
      assert((await list()).length);
    }
    await click("setup");
    await screenshot("setup");
    assert.deepEqual(errors, []);
    console.log("Sandbox PASS");
  } catch (e) {
    console.log(
      e.message,
      errors,
      (await p.locator("body").innerText()).slice(-450),
    );
    await screenshot("error");
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
