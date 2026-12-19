const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const base = process.env.APP_URL || "http://127.0.0.1:4197/";
const folder =
  (process.env.SHOT_DIR || "qa-temp/skyline") +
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
    await loc(s).click();
  };
  const u = (k) => tap(ui(k)),
    g = (k) => tap(ac(k));
  const has = (s) => loc(s).isVisible();
  const ss = async (name) => {
    await idle();
    await wait(60);
    if (width === 844 || name.startsWith("28"))
      await page.screenshot({ path: folder + name + ".png" });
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
    await ss("01-title");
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
    await u("reset");
    await ss("07-collection");
    const badFrames = await page
      .locator(".library .picture")
      .evaluateAll(async (cards) => {
        await document.fonts.ready;
        await Promise.all(
          cards.map((card) => card.querySelector(".unitFrame").decode()),
        );
        return cards
          .filter((card) => {
            const frame = card.querySelector(".unitFrame");
            const name = card.querySelector(".frameName");
            return (
              (card.querySelector(".frameGrade").textContent === "3") ===
                Boolean(card.querySelector(".frameShield")) ||
              frame?.naturalWidth !== 530 ||
              frame.naturalHeight !== 742 ||
              !name?.textContent.trim() ||
              card.closest(".cardPortrait")?.querySelector(".artName") ||
              name.scrollWidth > name.clientWidth + 1 ||
              name.getBoundingClientRect().width >
                card.getBoundingClientRect().width * 0.82
            );
          })
          .map((card) => card.getAttribute("aria-label"));
      });
    assert.deepEqual(badFrames, []);
    await loc('[data-filter="type"]').selectOption({ label: "Trigger" });
    await ss("29-triggers");
    const triggers = await page
      .locator(".library .picture")
      .evaluateAll(async (cards) => {
        return Promise.all(
          cards.map(async (card) => {
            const icon = card.querySelector(".frameTrigger");
            const frame = card.querySelector(".unitFrame");
            await Promise.all([icon.decode(), frame.decode()]);
            const box = icon.getBoundingClientRect();
            const rect = frame.getBoundingClientRect();
            if (
              box.left < rect.left + rect.width * 0.65 ||
              box.right > rect.right ||
              box.width < rect.width * 0.25
            )
              throw Error("Misaligned trigger icon");
            return icon.dataset.trigger;
          }),
        );
      });
    assert.deepEqual([...new Set(triggers)].sort(), [
      "Critical",
      "Draw",
      "Heal",
      "Stand",
    ]);
    await u("card:12");
    await ss("30-trigger-details");
    await u("back");
    await u("reset");
    await u("card:1");
    await ss("08-card-detail");
    await u("back");
    await u("Fight");
    await ss("03-fight-modes");
    await u("format");
    assert.match(await loc(".veil").innerText(), /Original, G, V, D/);
    await u("cancel");
    await u("setup");
    await ss("04-choose-opponent");
    await u("change");
    await u("back");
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
    if (width === 1280) {
      await u("again");
      await page.evaluate(() =>
        document.querySelector('[data-ui="skipIntro"]')?.click(),
      );
      await g("first:0");
      await idle();
      await page.keyboard.press("Escape");
      await g("quit");
      await g("forfeit");
      await loc(".outcome").waitFor();
    }
    await u("Home");
    await u("Player");
    await u("History");
    await ss("22-history");
    if (width === 1280) {
      await u("Decks");
      await page.locator('[data-ui^="deck:"]').last().click();
      await tap('[data-ui^="manage:"]');
      await u("delete");
      await tap('[data-ui^="remove:"]');
      await u("Player");
      await u("History");
    }
    await u(width === 1280 ? "watch:1" : "watch:0");
    await g("player");
    await wait(800);
    await g("player");
    await page.locator("#scrub").evaluate((el) => {
      el.value = Math.floor(el.max * 0.55);
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await ss("23-replay");
    await g("prevFrame");
    await g("nextFrame");
    await g("stopReplay");
    await u("Home");
    await u("Learn");
    await u("pick:2");
    await ss("25-learn-to-play");
    await u("train");
    await ss("26-support-lesson");
    await g("unit:0:0");
    assert.match(await loc(".coach").innerText(), /center column/i);
    await g("retryStep");
    await g("unit:0:1");
    await g("unit:1:1");
    await ss("14-boost");
    await g("do:1");
    await g("strikeNow");
    await tap(".shade " + ac("exitTraining"));
    for (const i of [0, 1, 3]) {
      await u("pick:" + i);
      await u("train");
      if (i === 0) {
        await g("keepAll");
      }
      if (i === 1) {
        await g("rides");
        await act(".handCard:last-child");
        await g("confirmDiscard");
        if (await has(ac("skip"))) await g("skip");
        await act(".handCard");
        await act(".unit.target");
        await g("do:0");
      }
      if (i === 3) {
        await g("hand:lessonShield");
        await page.reload();
        await u("Home");
        await u("Learn");
        await u("pick:3");
        await u("train");
        await g("advance");
      }
      await tap(".shade " + ac("exitTraining"));
    }
    assert.match(await loc(".cap").innerText(), /4 .?\/ ?4 COMPLETE/i);
    await u("back");
    await u("Fight");
    await u("Practice");
    await u("pick:1");
    await ss("27-practice");
    await u("train");
    await g("retry");
    await g("newExample");
    await g("exitTraining");
    console.log("Captured match states", Array.from(chosen));

    await u("back");
    await u("Decks");
    await u("new");
    await u("create");
    assert.ok(await loc(ui("equip")).isDisabled());
    await u("browse:Ride");
    await u("browse:Ride0");
    await u("inspect:3");
    await tap(".studioDialog " + ui("plus:3"));
    await u("save");
    await page.reload();
    await u("Home");
    await u("Decks");
    assert.match(await loc(".deckList").innerText(), /MY DECK/i);
    await u("Cards");
    await loc("#search").fill("does-not-exist");
    assert.match(await loc(".library").innerText(), /No matches/i);
    await u("reset");
    await u("card:1");
    await u("try");
    await g("exitTraining");
    await u("back");
    await u("Fight");
    await u("Practice");
    assert.equal(await page.locator(ui("pick:4")).count(), 0);
    await u("back");
    await u("setup");
    await u("ai:2");
    await u("change");
    assert.equal(await page.locator(ui("deck:mix")).count(), 0);
    await u("starters");
    await u("deck:starter1");
    await u("use:starter1");
    await u("start");
    await g("first:1");
    await g("keepAll");
    await page.reload();
    await u("Home");
    await u("Fight");
    await u("setup");
    await u("start");
    await u("cancel");
    await u("Home");
    assert.match(await loc(ui("resume")).innerText(), /Lyra/i);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.match(
      await page.evaluate(
        () => getComputedStyle(document.body, "::after").content,
      ),
      /Rotate/,
    );
    await page.setViewportSize({ width, height });
    await page.evaluate(() =>
      localStorage.setItem("vanonline.local.1", '{"version":900}'),
    );
    await page.reload();
    await u("Home");
    await u("mute");
    assert.ok(await has("#storageWarning"));
    assert.equal(
      await page.evaluate(() => localStorage.getItem("vanonline.local.1")),
      '{"version":900}',
    );
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(
      e.message,
      await page
        .locator("#app")
        .innerText()
        .catch(() => ""),
    );
    await page.screenshot({ path: folder + "sky-fail-" + width + ".png" });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
