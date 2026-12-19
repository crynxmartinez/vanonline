const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const assert = require("node:assert/strict");
const base = "http://127.0.0.1:5697/";
async function test(width, browser) {
  const height = { 844: 390, 915: 412, 1280: 720, 1920: 1080 }[width];
  const p = await browser.newPage({
    hasTouch: true,
    reducedMotion: width === 915 ? "no-preference" : "reduce",
    viewport: { width, height },
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("error", e.message);
  });
  const act = (key, t = "action") =>
    p
      .locator("[data-" + t + '="' + key + '"]')
      .first()
      .tap({ timeout: 12000 });
  const ui = (k) => act(k, "ui"),
    c = (k) => act(k, "combo");
  const shot = async (name) => {
    await p.screenshot({
      path: "qa-temp/six-review/" + width + "/" + name + ".png",
    });
    console.log(width, name);
  };
  try {
    await p.goto(base);
    await ui("Home");
    await ui("Fight");
    await shot("fight-v2");
    await ui("combos");
    for (let i = 0; i < 6; i++) await c("open-" + i);
    await c("open-2");
    await shot("library-v2");
    await c("analyze");
    await c("100");
    await p
      .getByText(/100 evaluated/)
      .first()
      .waitFor({ timeout: 60000 });
    await shot("analyzer");
    await c("back");
    await c("copy");
    await p.locator("#studioSearch").waitFor({ timeout: 8000 });
    await shot("new-deck");
    await p.reload();
    await ui("Home");
    await ui("Fight");
    await ui("Challenges");
    await ui("scenario:1");
    await act("assist");
    await act("fill:0");
    const total = await p.locator(".battleScore").innerText();
    await shot("forecast");
    await p.locator(".matchGear").tap();
    await shot("match-menu");
    await act("resumePlay");
    assert.equal(total, await p.locator(".battleScore").innerText());
    await act("zone:Guardians");
    await act("removeGuard:0");
    assert.notEqual(total, await p.locator(".battleScore").innerText());
    await p.reload();
    await ui("Home");
    await ui("Decks");
    await ui("combos");
    await c("try");
    await p
      .locator('[data-action="first:0"],[data-action="keepAll"]')
      .first()
      .waitFor({ timeout: 22000 });
    if (await p.locator('[data-action="first:0"]').isVisible())
      await act("first:0");
    await act("keepAll");
    await p.locator(".matchGear").waitFor();
    await shot("try");
    assert.deepEqual(errors, []);
  } catch (e) {
    await shot("failed");
    console.log((await p.locator("body").innerText()).slice(-550));
    throw e;
  } finally {
    await p.close();
  }
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
  });
  try {
    for (const w of process.argv.slice(2)) await test(Number(w), browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.log(e);
  process.exitCode = 1;
});
