const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    process.env.USERPROFILE +
      "/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const folder = process.env.SHOT_DIR || "qa-temp/2026-12-18-boss";
fs.mkdirSync(folder, { recursive: true });
(async () => {
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: false,
    plugins: [
      {
        name: "test-only-inspection",
        enforce: "pre",
        transform(source, id) {
          if (id.endsWith("/src/main.ts"))
            return (
              source +
              `
      import {ready as testReady} from "./game";
      import {duel as testDuel,strike as testStrike,play as testPlay,guard as testGuard} from "./test-support/battle-scene";
      window.inspectFixture=(boss)=>{
        resetMatch(); root.className=""; data.prefs.mute=true;data.prefs.reduced=true;
        const s=testDuel(),p=s.players[0];
        if(boss){
          s.phase="main";s.active=0;
          p.approvedSet=p.roundTwo=p.personaSet=p.supportSet=p.chainSet=p.eligibilitySet=true;
          p.field[1]=testReady({key:4001,id:"boss"});
          p.hand=[{key:4001,id:"second"}];
          p.damage=[0,1].map(i=>({id:"d"+i,key:2,up:true}));
          for(const slot of [0,2,3])p.field[slot]=testReady({key:42,id:"a"+slot});
          ui.game=s;ui.preview=p.field[1];
        }else{
          p.hand.push(...Array.from({length:10},(_,i)=>({id:"extra"+i,key:47})));
          ui.game=testPlay(s,testStrike(),testGuard);
        }
        render(ui.game);
      }`
            );
        },
      },
    ],
    envFile: false,
    cacheDir: folder + "/vite",
    server: {
      host: "127.0.0.1",
      port: 4266,
      strictPort: true,
      hmr: false,
      watch: null,
    },
  });
  await server.listen();
  let browser, page;
  const errors = [];
  try {
    browser = await chromium.launch({
      executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
      headless: true,
      timeout: 50000,
    });
    const ui = (k) => page.locator('[data-ui="' + k + '"]:visible').last();
    const tap = async (k) => {
      console.log(k);
      await ui(k).tap();
    };
    const shot = async (name) => {
      await page.waitForTimeout(300);
      await page.screenshot({ path: folder + "/" + name + ".png" });
    };
    const local = () =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem("vanonline.local.1")),
      );
    async function start(width, height) {
      page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => {
        errors.push(e.message);
        console.error(e.message);
      });
      await page.route("**/api/**", (r) => r.abort());
      await page.goto(server.resolvedUrls.local[0]);
      await ui("Home").waitFor({ timeout: 60000 });
      await tap("Home");
      await tap("Decks");
    }
    if (process.argv.includes("proof")) {
      await start(844, 390);
      await tap("Cards");
      await tap("card:2029");
      await page.getByText("Related cards", { exact: true }).first().tap();
      const targets = page
        .locator(".labRelations summary")
        .filter({ hasText: "High Beast" })
        .first();
      await targets.tap();
      await targets.evaluate((el) => el.scrollIntoView({ block: "start" }));
      assert.match(await targets.innerText(), /24/);
      await shot("01-akane");
      await page
        .locator(".labRelations button:visible")
        .filter({ hasText: "Toypugal" })
        .first()
        .tap();
      await page.getByText("Related cards", { exact: true }).first().tap();
      const back = page
        .locator(".labRelations summary")
        .filter({ hasText: "Direct support" })
        .first();
      await back.tap();
      const reference = page
        .locator(".labRelations button:visible")
        .filter({ hasText: "Akane" })
        .first();
      await reference.scrollIntoViewIfNeeded();
      await shot("02-reverse");
      await page.evaluate(() => window.inspectFixture(true));
      const cost = page.locator(".conditions");
      await cost.scrollIntoViewIfNeeded();
      assert.match(await cost.innerText(), /Allies 3/);
      await shot("04-branches");
      await page.setViewportSize({ width: 667, height: 375 });
      await page.evaluate(() => window.inspectFixture(false));
      await shot("07-guard");
      assert.deepEqual(errors, []);
      console.log("INSPECTION PROOFS PASSED");
      return;
    }
    await start(844, 390);
    await tap("new");
    await tap("bossPicker");
    await page
      .locator("details")
      .filter({ has: page.locator('[data-ui="buildBoss:4006"]') })
      .locator("summary")
      .first()
      .tap();
    await tap("buildBoss:4006");
    await shot("03-guide");
    await tap("viewChain");
    await shot("05-chain");
    await tap("fillChain");
    await tap("packagePreview");
    await tap("applyPackage");
    await shot("03-package");
    const initial = await local();
    assert.equal(initial.draft.ride[3], 4006);
    await page.locator(".workBar input").first().fill("name:Amber Dragon");
    await shot("06-search");
    await tap("reset");
    await tap("hand");
    await page.fill("#labSeed", "7409");
    await tap("setSeed");
    await tap("handPractice:-1");
    for (let i = 0; i < 85 && !(await ui("handPractice:-3").count()); i++) {
      const choices = page.locator(
        '.labHand button[data-ui^="handPractice:"]:visible:not([data-ui*="-"])',
      );
      const labels = await choices.allTextContents();
      if (!labels.length) throw Error("No legal buttons");
      const index = labels.findIndex((t) => /^ride( |$)/i.test(t));
      const best = index >= 0 ? index : 0;
      console.log(labels[best]);
      await choices.nth(best).tap();
    }
    await ui("handPractice:-3").waitFor();
    await shot("08-practice");
    assert.deepEqual((await local()).history, initial.history);
    await tap("cancel");
    await tap("manage");
    await tap("equip");
    const saved = await local();
    assert.equal(saved.equipped, initial.draft.id);
    await page.reload();
    await ui("Home").waitFor({ timeout: 60000 });
    await tap("Home");
    await tap("Decks");
    assert.equal((await local()).equipped, saved.equipped);
    await tap("manage:" + saved.equipped);
    await tap("exportList");
    const code = await page.inputValue("#labCode");
    assert.ok(code.startsWith("VO2."));
    await shot("10-share");
    const a = page;
    await start(667, 375);
    await tap("importList");
    const beforeImport = await local();
    await page.fill("#labInput", "VO2.bad!");
    await tap("previewImport");
    assert.deepEqual(await local(), beforeImport);
    await page.fill("#labInput", code);
    await tap("previewImport");
    await shot("10-import");
    await tap("acceptImport");
    const copy = (await local()).draft;
    assert.deepEqual(copy.units, initial.draft.units);
    assert.deepEqual(copy.ride, initial.draft.ride);
    assert.deepEqual(copy.g, initial.draft.g);
    assert.notEqual(copy.id, initial.draft.id);
    await tap("manage");
    await tap("revisions");
    await page.fill("#versionLabel", "Original Eclipse");
    await tap("snapshot");
    await tap("cancel");
    await tap("manage");
    await tap("rename");
    await page.fill("#name", "New branch");
    await tap("renameSave");
    await tap("manage");
    await tap("revisions");
    await tap("compareRevision:0");
    await shot("10-compare");
    await tap("branchList");
    assert.equal((await local()).draft.name, "New branch");
    assert.equal((await local()).decks.length, 1);
    await tap("manage");
    await tap("revisions");
    await tap("compareRevision:0");
    await tap("restoreRevision");
    assert.equal((await local()).draft.name, copy.name);
    await tap("undo");
    assert.equal((await local()).draft.name, "New branch");
    page = a;
    await page.setViewportSize({ width: 1440, height: 810 });
    const evidence = await page.evaluate(async () => {
      const { beginRun, record, reconstruct, finish } = await import(
          "/src/records.ts"
        ),
        { actor, apply } = await import("/src/game.ts"),
        { policy } = await import("/src/ai.ts"),
        { builtins } = await import("/src/workshop.ts");
      const key = "vanonline.local.1",
        data = JSON.parse(localStorage.getItem(key)),
        deck = data.decks.find((d) => d.id === data.equipped);
      const run = beginRun(deck, builtins[0], 2, 7409);
      let s = reconstruct(run);
      for (let i = 0; i < 900 && s.phase !== "over"; i++) {
        const m = policy(s, 2, run.setup.lists[actor(s)].ride[3], "Adaptive");
        record(run, s, m);
        s = apply(s, m);
      }
      if (s.phase !== "over") throw Error("Fixture stalled");
      finish(data, run, s);
      localStorage.setItem(key, JSON.stringify(data));
      return { result: run.result, battles: s.battles.length };
    });
    console.log(evidence);
    await page.reload();
    await ui("Home").waitFor({ timeout: 60000 });
    await tap("Home");
    await tap("Player");
    await tap("History");
    await shot("09-history");
    await tap("analysisRun:0");
    await shot("09-report");
    assert.match(await page.locator("body").innerText(), /Standout/i);
    await page.locator('[data-ui^="jumpBattle:"]').first().press("Enter");
    await page.waitForSelector(".arena");
    await shot("09-replay");
    assert.deepEqual(errors, []);
    console.log("BOSS JOURNEY PASSED");
  } catch (e) {
    if (page) {
      console.log((await page.locator("body").innerText()).slice(-650));
      await page.screenshot({ path: folder + "/failure.png" });
    }
    throw e;
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
