const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const base = process.env.APP_URL || "http://127.0.0.1:4197/";
const folder =
  (process.env.SHOT_DIR || "qa-temp/review") +
  "/" +
  (process.argv[2] || 844) +
  "/";
fs.mkdirSync(folder, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
    headless: true,
    timeout: 35000,
  });
  const width = Number(process.argv[2]) || 844,
    height = { 844: 390, 915: 412, 1280: 720, 1920: 1080 }[width];
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 1000,
    reducedMotion: width === 915 ? "no-preference" : "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.setDefaultTimeout(11000);
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (a) =>
      a.length === 1 && a instanceof Uint32Array
        ? ((a[0] = 100), a)
        : random(a);
  });
  const loc = (s) => page.locator(s).first(),
    ui = (k) => '[data-ui="' + k + '"]',
    ac = (k) => '[data-action="' + k + '"]';
  const wait = (ms) => page.waitForTimeout(ms);
  const idle = async () => {
    await page.waitForFunction(
      () => !document.querySelector("#app[aria-busy]"),
      null,
      { timeout: 12000, polling: 50 },
    );
  };
  const tap = async (s) => {
    await idle();
    if (width === 915) await loc(s).tap();
    else await loc(s).click();
  };
  const u = (k) => tap(ui(k)),
    g = (k) => tap(ac(k));
  const has = (s) => loc(s).isVisible();
  const ss = async (name) => {
    await idle();
    await wait(60);
    if (true) await page.screenshot({ path: folder + name + ".png" });
    console.log(name);
  };
  const resume = async () => {
    await page.reload();
    await u("Home");
    await u("resume");
    await idle();
  };
  try {
    await page.goto(base);
    await loc(ui("Home")).waitFor();
    await page.evaluate(() => document.fonts.ready);
    console.log(
      "Load ms",
      await page.evaluate(() => Math.round(performance.now())),
    );
    await u("Home");
    await ss("02-home");
    await u("profile");
    await loc("#name").fill("Raphael");
    await u("profileSave");
    await u("Settings");
    await ss("24-settings");
    if (width !== 915) await u("toggle:reduced");
    await u("Decks");
    await ss("05-decks");
    await u("deck:starter0");
    await u("duplicate");
    await tap('[data-ui^="manage:"]');
    await u("rename");
    await loc("#name").fill("Azure Flight");
    await u("renameSave");
    await tap('[data-ui^="edit:"]');
    await ss("06-deck-editor");
    assert.ok(await loc(ui("plus:1")).isDisabled());
    await u("analysis");
    await ss("analysis");
    await u("cancel");
    await u("hand");
    await ss("hand");
    await u("chooseHand:0");
    await u("commitHand");
    await ss("redrawn");
    await u("cancel");
    await u("minus:42");
    assert.ok(await loc(ui("equip")).isDisabled());
    await u("undo");
    assert.ok(await loc(ui("equip")).isEnabled());
    await u("minus:42");
    await loc("#studioSearch").fill("BT01/042");
    await u("inspect:42");
    await tap(".studioDialog " + ui("plus:42"));
    await u("equip");

    await u("Cards");
    await ss("library");
    await page.evaluate(
      () =>
        (document.querySelector(".library .artLayer").src =
          "data:image/png;base64,broken"),
    );
    await loc(".library [aria-label='Art unavailable']").waitFor({
      state: "attached",
    });
    await u("card:1");
    await ss("details");
    await u("back");
    await u("Fight");
    await ss("fight");
    await u("Campaign");
    await ss("campaign");
    await u("Fight");
    await u("Challenges");
    await ss("challenges");
    await u("scenario:4");
    await ss("order");
    await g("pick:0");
    await ss("choose");
    await g("unit:0:4");
    await g("pick:1");
    await ss("challengeEnd");
    if (!(await has(ac("leaveChallenge")))) throw Error("challenge incomplete");
    await g("leaveChallenge");
    await u("scenario:2");
    await tap(".handCard");
    await g("unit:0:4");
    await g("do:0");
    await g("stageDamage:0");
    await g("stageDamage:1");
    await g("stageDamage:0");
    assert.equal(await has(ac("payAll")), false);
    await g("stageDamage:0");
    await ss("flip");
    await g("payAll");
    await loc(".pickGrid").waitFor();
    await ss("nested");
    await page.reload();
    await u("Home");
    await u("Fight");
    await u("Challenges");
    await u("scenario:1");
    await g("assist");
    await ss("assist");
    await g("fill:0");
    await ss("guard");
    await g("power:attack");
    await ss("power");
    await tap(".breakdown [data-action=close]");
    await g("zone:Guardians");
    await g("removeGuard:0");
    await ss("revised");
    await loc(ac("unit:0:1")).dispatchEvent("pointerdown", {
      pointerType: "touch",
    });
    await wait(560);
    await ss("inspect");
    await tap(".dialog [data-action=close]");
    await page.reload();
    await u("Home");
    await u("Fight");
    await u("setup");
    await loc("#rival").selectOption("ai-5005");
    await ss("roster");
    if (process.argv[3] !== "full") {
      assert.deepEqual(errors, []);
      console.log("PASSED");
      return;
    }
    await loc("#rival").selectOption("");
    await u("Settings");
    await loc('[data-filter="speed"]').selectOption("2");
    await u("Fight");
    await u("setup");
    await u("start");
    await ss("09-versus");
    await page.evaluate(() =>
      document.querySelector('[data-ui="skipIntro"]')?.click(),
    );
    await g("first:0");
    await tap(".dealt button");
    await ss("10-opening-hand");
    await g("keep");
    await g("rides");
    await tap(".handCard");
    await ss("11-ride");
    await resume();
    await g("confirmDiscard");
    if (await has(ac("skip"))) await g("skip");
    await ss("13-battlefield");
    for (const zone of [
      ".physical",
      ".handCard",
      ".stack:not(.back, .empty)",
    ]) {
      assert.ok(
        await has(zone + " .unitFrame"),
        "Missing compact frame in " + zone,
      );
    }
    assert.equal(await page.locator(".back .unitFrame").count(), 0);
    if (width === 1920) await ss("28-desktop-battlefield");
    // Inspect the first, center and last cards, including the tilted outer edges.
    const hand = page.locator(".arena > .handCard");
    const handSize = await hand.count();
    for (const i of [0, Math.floor(handSize / 2), handSize - 1]) {
      const card = hand.nth(i);
      if (width >= 1000) {
        const box = await card.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.25);
      } else {
        await page.keyboard.press("Tab");
        await card.focus();
      }
      await wait(240);
      const visible = await card.evaluate((el) => {
        const frame = el.querySelector(".unitFrame").getBoundingClientRect();
        const arena = el.parentElement.getBoundingClientRect();
        const overlay = getComputedStyle(el.lastElementChild);
        const power = el.querySelector(".framePower").getBoundingClientRect();
        return (
          frame.bottom <= arena.bottom &&
          frame.left >= arena.left &&
          frame.right <= arena.right &&
          overlay.visibility === "hidden" &&
          el.contains(
            document.elementFromPoint(
              power.x + power.width / 2,
              power.y + power.height / 2,
            ),
          )
        );
      });
      assert.ok(
        visible,
        "Entire hand preview and power must be visible on card " + i,
      );
      if (i === Math.floor(handSize / 2) && (width === 844 || width === 1920)) {
        await page.screenshot({
          path: folder + "32-hand-preview-" + width + ".png",
        });
      }
      if (width >= 1000) await page.mouse.move(1, 1);
      else await card.blur();
    }
    await g("zone:Fight log");
    await ss("19-fight-log");
    await tap(".logCard");
    await g("close");
    await g("options");
    await ss("20-pause");
    await g("preferences");
    await u("back");
    await g("saveExit");
    await resume();
    assert.ok(await has(".arena"));
    const act = async (s) => {
      await idle();
      await loc(s).evaluate((el) => el.click());
    };
    const chosen = new Set();
    async function once(name) {
      if (chosen.has(name)) return;
      chosen.add(name);
      await ss(name);
    }
    let edit = false;
    for (let turn = 0; turn < 650; turn++) {
      await idle();
      if (await has(".outcome")) break;
      if (turn % 30 === 0)
        console.log(turn, (await page.locator("body").innerText()).slice(-100));
      const status = await page.evaluate(() => {
        const b = (s) => document.querySelector(s),
          a = (k) => b('[data-action="' + k + '"]');
        const text = b(".turn strong")?.innerText.toLowerCase() || "";
        const attack = [0, 1, 2].find((i) =>
          a("unit:0:" + i)?.querySelector(".physical:not(.rest)"),
        );
        return {
          text,
          attack,
          automatic: !!b(".thinking"),
          check: !!b(".revealCard"),
          trigger: !!b(".revealCard .frameTrigger"),
          guard: !!b(".guardHand"),
          bonus: !!b(".unit.target"),
          actions: [...document.querySelectorAll("[data-action]")].map(
            (b) => b.dataset.action,
          ),
        };
      });
      const { text, attack, automatic, check, guard, bonus, actions } = status;
      if (status.trigger && !automatic) await once("31-trigger-reveal");
      if (check)
        await once(
          text.includes("damage") ? "17-damage-check" : "16-drive-check",
        );
      if (automatic) {
        await wait(110);
        continue;
      }
      if (await has(".pickPanel")) {
        if (await has(".pickPanel [data-action=skip]"))
          await tap(".pickPanel [data-action=skip]");
        else {
          await tap(".pickCard");
          await g("gallery:confirm");
        }
        continue;
      }
      if (actions.includes("acceptMove")) {
        await g("acceptMove");
        continue;
      }
      if (actions.includes("skip")) {
        await g("skip");
        continue;
      }
      if (actions.includes("strikeNow")) {
        await once("15-attack");
        await g("strikeNow");
        continue;
      }
      if (actions.includes("do:0")) {
        if (text.includes("battle") && actions.includes("do:1"))
          await once("14-boost");
        await g(actions.includes("do:1") ? "do:1" : "do:0");
        continue;
      }
      if (text.includes("check")) {
        const heal = actions.find((x) => x.startsWith("heal:"));
        if (heal) await g(heal);
        else if (bonus) await act(".unit.target");
        else if (actions.includes("trigger:drawTrigger"))
          await g("trigger:drawTrigger");
        else if (await has('[data-action^="trigger:"]'))
          await tap('[data-action^="trigger:"]');
        else await wait(140);
        continue;
      }
      if (guard) {
        if (
          !edit &&
          (await has('.guardHand button:enabled:not([aria-label*="Perfect"])'))
        ) {
          await act('.guardHand button:enabled:not([aria-label*="Perfect"])');
          if (await has(".choose button"))
            await act(".choose button:last-child");
          if (await has(ac("zone:Guardians"))) {
            await once("18-guard");
            await resume();
            await g("zone:Guardians");
            await g("removeGuard:0");
            edit = true;
          }
        }
        await g("advance");
        continue;
      }
      if (text.includes("ride") && actions.includes("rides")) {
        await g("rides");
        await act(".handCard:enabled");
        await g("confirmDiscard");
        continue;
      }
      if (text.includes("main") && !chosen.has("12-call-unit")) {
        const card = await page.evaluate(
          () =>
            [...document.querySelectorAll(".handCard")].find(
              (b) => +b.querySelector(".frameGrade").innerText <= 1,
            )?.dataset.action,
        );
        if (card) {
          await act(ac(card));
          if (await has(".unit.target")) {
            await once("12-call-unit");
            await act(".unit.target");
            continue;
          }
        }
      }
      if (text.includes("battle") && attack !== undefined) {
        await g("unit:0:" + attack);
        await g("unit:1:1");
        continue;
      }
      if (actions.includes("advance")) {
        await g("advance");
        continue;
      }
      if (await has(".outcome")) break;
      await wait(105);
    }
    await loc(".outcome").waitFor();
    await ss("21-result");
    assert.ok(edit);

    await u("review:0");
    await ss("review");
    await tap('.momentList button:has-text("You")');
    await g("moments");
    await g("mark");
    await ss("bookmarked");
    const original = await page.evaluate(() =>
      localStorage.getItem("vanonline.local.1"),
    );
    await g("branch");
    await ss("fork");
    await g("options");
    await g("retryBranch");
    await g("options");
    await g("returnReplay");
    await g("stopReplay");
    assert.deepEqual(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("vanonline.local.1")).history,
      ),
      JSON.parse(original).history,
    );
    await u("Home");
    await u("Player");
    await u("History");
    await ss("history");
    console.log("PASSED");
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log(
      await page
        .locator("body")
        .innerText()
        .catch(() => ""),
    );
    await page.screenshot({ path: folder + "error.png" }).catch(() => {});
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
